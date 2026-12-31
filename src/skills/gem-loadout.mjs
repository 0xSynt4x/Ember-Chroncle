import {SLOTS} from '../core/data.mjs';
import {socketGroups} from '../items/socket-layout.mjs';
import {gemDefinition, gemInstance} from './gem-instances.mjs';
import {itemSocketedLines, socketedSupportApplies, CRAB_TOTEM_ID,
  CRAB_TOTEM_DEFINITION, globalSkillGemQualityBonus} from './unique-socketed.mjs';
import {itemSupportGems} from '../items/pob-mods.mjs';
import {localGemExperienceFactor, supportedActiveGemBonuses} from './gem-levels.mjs';

const socketColorByName = {red: '红', green: '绿', blue: '蓝'};

const equipmentOrder = SLOTS.map(({id}) => id);
export {gemDefinition};
export const equipmentSlotOrder = Object.freeze([...equipmentOrder]);

function itemGroups(item) {
  if (!item?.sockets) return [];
  return socketGroups(item);
}

function groupGemIds(item, indexes) {
  return indexes.map(index => item.sockets.gemIds[index]);
}

// "+N to Level of Socketed X Gems" scope words against gem tags/types.
const SOCKETED_LEVEL_SCOPES = {
  all: () => true,
  skill: d => !isSupport(d),
  support: d => isSupport(d),
  golem: d => (d.skillTypes ?? []).includes('Golem'),
  warcry: d => (d.skillTypes ?? []).includes('Warcry') || (d.tags ?? []).includes('warcry'),
  curse: d => (d.tags ?? []).some(tag => tag === 'curse' || tag === '诅咒'),
  aura: d => (d.tags ?? []).some(tag => tag === 'aura' || tag === '光环'),
  herald: d => (d.tags ?? []).some(tag => tag === 'herald' || tag === '捷'),
  minion: d => (d.tags ?? []).some(tag => tag === 'minion' || tag === '召唤'),
  spell: d => (d.tags ?? []).some(tag => tag === 'spell' || tag === '法术'),
  melee: d => (d.tags ?? []).some(tag => tag === 'melee' || tag === '近战'),
  bow: d => (d.tags ?? []).some(tag => tag === 'bow' || tag === '弓'),
  fire: d => (d.tags ?? []).some(tag => tag === 'fire' || tag === '火焰'),
  cold: d => (d.tags ?? []).some(tag => tag === 'cold' || tag === '冰霜'),
  lightning: d => (d.tags ?? []).some(tag => tag === 'lightning' || tag === '闪电'),
  elemental: d => (d.tags ?? []).some(tag =>
    ['fire', 'cold', 'lightning', '火焰', '冰霜', '闪电'].includes(tag)),
  strength: d => (d.tags ?? []).includes('strength'),
  dexterity: d => (d.tags ?? []).includes('dexterity'),
  intelligence: d => (d.tags ?? []).includes('intelligence'),
  vaal: d => (d.tags ?? []).includes('vaal') || d.id?.includes('vaal'),
  // Movement skill gems only: Minion Speed carries an English
  // 'movement' tag for its effect, but it is a support, not a
  // movement gem, so Bronn's Lithe must not raise it.
  movement: d => !isSupport(d) &&
    ((d.tags ?? []).some(tag => tag === 'movement' || tag === '位移') ||
     (d.skillTypes ?? []).includes('Movement')),
};
function socketedLevelScopeApplies(scope, definition) {
  const check = SOCKETED_LEVEL_SCOPES[scope];
  return check ? check(definition) : false;
}

function isSupport(definition) {
  return Boolean(definition?.roles?.includes('support')) ||
    definition?.category === 'support' || definition?.category === 'support-hybrid';
}

function isPersistent(definition) {
  return Boolean(definition?.roles?.includes('persistent')) || definition?.category === 'persistent';
}

function isActive(definition) {
  return Boolean(definition) && (definition.roles?.includes('active') || definition.category === 'active');
}

// Empower/Enhance already reach ordinary active-gem contexts through
// systems.linkedActiveGemBonuses. Writing the same bonus into those
// members' levelBonus/qualityBonus would count it twice, because the
// context projection starts from instance level/quality plus these
// fields. The members that never become active contexts are pure
// persistent skills (auras/heralds/stances and similar reservations)
// and curse hexes/marks; their consumers read levelBonus/qualityBonus
// directly, so loadout is the one place that can supply the bonus
// without touching engine/systems. Persistent minions, banners and
// deployment skills do become contexts and stay on the systems path.
const BANNER_IDS = new Set(['pob-war-banner', 'pob-dread-banner', 'pob-defiance-banner']);
function receivesSupportedGemBonuses(member) {
  const definition = member?.definition;
  if (!member?.instance || !definition || isSupport(definition)) return false;
  const tags = definition.tags ?? [];
  if (tags.includes('诅咒') || tags.includes('curse')) return true;
  if (!isPersistent(definition)) return false;
  if (BANNER_IDS.has(definition.id)) return false;
  if (definition.deploymentEffectRules?.length) return false;
  if (tags.includes('召唤') || tags.includes('召唤生物') || tags.includes('minion')) return false;
  if ((definition.skillTypes ?? []).some(type =>
    ['Minion', 'Banner', 'SummonsTotem', 'Trap', 'Mine', 'Brand'].includes(type))) return false;
  return true;
}

// One copy of each support effect applies, at its highest effective
// level; a socketed copy wins ties over granted/cross-item copies.
// Empower and Enhance are different effects and both apply. The
// support's own socketed level bonus counts here. Global support-gem
// level lines live in stats, which loadout deliberately does not
// read; the main-context path includes those through supportSource.
function applySupportedGemBonuses(groups) {
  for (const group of groups) {
    const targets = group.members.filter(receivesSupportedGemBonuses);
    if (!targets.length) continue;
    const bestByEffect = new Map();
    for (const support of group.supports) {
      if (!support.instance || !support.definition) continue;
      const effectiveLevel = support.instance.level + (support.levelBonus || 0);
      const bonus = supportedActiveGemBonuses(support.definition.id, effectiveLevel);
      if (!bonus.level && !bonus.quality) continue;
      const effect = support.definition.effectId ?? support.definition.id;
      const candidate = {...bonus, effectiveLevel,
        granted: Boolean(support.sourceKind)};
      const previous = bestByEffect.get(effect);
      if (!previous || candidate.effectiveLevel > previous.effectiveLevel
        || (candidate.effectiveLevel === previous.effectiveLevel
          && previous.granted && !candidate.granted)) {
        bestByEffect.set(effect, candidate);
      }
    }
    if (!bestByEffect.size) continue;
    let level = 0, quality = 0;
    for (const bonus of bestByEffect.values()) {
      level += bonus.level;
      quality += bonus.quality;
    }
    for (const target of targets) {
      target.levelBonus = (target.levelBonus || 0) + level;
      target.qualityBonus = (target.qualityBonus || 0) + quality;
    }
  }
}

function sourceRecord({slot, item, group, socketIndex, instance, definition, role, supportedInstanceId = null, reason = ''}) {
  return {
    id: item.id + ':' + socketIndex + ':' + (instance?.id ?? 'empty') + ':' + role,
    kind: 'gem-instance',
    equipmentSlot: slot,
    itemId: item.id,
    socketIndex,
    linkGroupId: item.id + ':' + group.start,
    gemInstanceId: instance?.id ?? null,
    definitionId: definition?.id ?? instance?.definitionId ?? null,
    supportedInstanceId,
    mechanismId: definition?.effectId ?? definition?.id ?? null,
    role,
    activation: isPersistent(definition)
      ? 'persistent'
      : role === 'support' ? 'passive' : 'scheduled',
    order: [equipmentOrder.indexOf(slot), socketIndex, group.start],
    valid: !reason,
    reason,
  };
}

export function equippedGemGroups(state) {
  const groups = [];
  // Ashes of the Stars: quality of all skill gems (supports included).
  const globalQuality = globalSkillGemQualityBonus(state);
  // The Squire / Uul-Netol's Vow: supports socketed in that item also
  // support skills from the main hand / body armour.
  const crossSupports = {weapon: [], body: []};
  for (const slot of equipmentOrder) {
    const item = state?.equipment?.[slot];
    if (!item?.id || !item.sockets) continue;
    const socketed = itemSocketedLines(item);
    for (const group of itemGroups(item).sort((a, b) => a.start - b.start)) {
      const ids = groupGemIds(item, group.indexes);
      const members = group.indexes.map((socketIndex, offset) => {
        const instanceId = ids[offset];
        const instance = instanceId ? gemInstance(state, instanceId) : null;
        const definition = instance ? gemDefinition(instance.definitionId) : null;
        const reason = instanceId && !instance ? '宝石实例不存在' : instance && !definition ? '宝石定义不存在' : '';
        // No socket-colour quality bonus in PoE (removed 2026-12-30);
        // quality bonuses only come from real sources (Ashes of the
        // Stars, unique/affix lines parsed below).
        let qualityBonus = definition ? globalQuality : 0;
        let levelBonus = 0;
        let xpFactor = 1;
        if (definition && socketed) {
          const color = item.sockets.colors[socketIndex];
          for (const entry of socketed.quality) {
            if (entry.color && socketColorByName[entry.color] !== color) continue;
            if (entry.scope === 'support' && !isSupport(definition)) continue;
            qualityBonus += entry.amount;
          }
          const isVaal = definition.id?.includes('vaal') ||
            (definition.tags ?? []).includes('vaal');
          for (const entry of socketed.levelMods) {
            if (entry.color && socketColorByName[entry.color] !== color) continue;
            if (entry.nonVaal && isVaal) continue;
            if (entry.curse && !(definition.tags ?? []).some(tag => tag === 'curse' || tag === '诅咒')) continue;
            if (entry.scope && !socketedLevelScopeApplies(entry.scope, definition)) continue;
            levelBonus += entry.amount;
          }
          if (socketed.blueXpPct && color === '蓝') {
            xpFactor = 1 + socketed.blueXpPct / 100;
          }
        }
        // Enlighten/Empower/Enhance quality is local: it speeds only
        // that gem's own training and multiplies socket XP lines.
        // Effective quality includes Ashes/socketed quality bonuses.
        // Granted copies are not real instances and gain no XP; the
        // engine already skips sourceKind supports in its XP path.
        if (definition && instance) {
          xpFactor *= localGemExperienceFactor(definition.id,
            instance.quality + qualityBonus);
        }
        return {socketIndex, instance, definition, qualityBonus, levelBonus,
          xpFactor, reason,
          equipmentSlot: slot, itemId: item.id, groupStart: group.start};
      });
      const active = members.filter(member => isActive(member.definition));
      const persistent = members.filter(member => isPersistent(member.definition));
      const supports = members.filter(member => isSupport(member.definition));
      // Injected supports: unique/corruption "Socketed Gems are
      // Supported by Level X Y" lines and affix grants. They support
      // every group of the item (printed scope permitting) at the
      // fixed printed level, with no quality and no requirements.
      const targets = [...active, ...persistent];
      const injected = [
        ...(socketed?.supports ?? []).map(entry => ({...entry, sourceKind: 'unique'})),
        ...itemSupportGems(item).map(entry => ({
          id: entry.id, level: entry.level, scope: 'all',
          source: entry.source, sourceKind: 'affix',
        })),
      ];
      for (const entry of injected) {
        if (targets.length &&
            !targets.some(member => socketedSupportApplies(entry.scope, member.definition))) {
          continue;
        }
        const definition = entry.id === CRAB_TOTEM_ID
          ? CRAB_TOTEM_DEFINITION : gemDefinition(entry.id);
        if (!definition) continue;
        supports.push({
          socketIndex: group.start, groupStart: group.start,
          instance: {
            id: item.id + ':' + entry.sourceKind + '-support:' + entry.id + ':' + group.start,
            definitionId: entry.id, level: entry.level, xp: 0, quality: 0,
          },
          definition, qualityBonus: 0, levelBonus: 0, xpFactor: 1, reason: '',
          equipmentSlot: slot, itemId: item.id,
          sourceKind: entry.sourceKind, sourceName: entry.source,
        });
      }
      if (socketed?.supportAlsoMainHand || socketed?.supportAlsoBody) {
        const target = socketed.supportAlsoMainHand ? 'weapon' : 'body';
        for (const member of members.filter(entry => isSupport(entry.definition))) {
          crossSupports[target].push({...member, sourceKind: 'cross',
            sourceName: socketed.supportAlsoMainHand ? 'The Squire' : "Uul-Netol's Vow"});
        }
      }
      groups.push({
        id: item.id + ':' + group.start,
        equipmentSlot: slot,
        itemId: item.id,
        indexes: [...group.indexes],
        start: group.start,
        members,
        active,
        persistent,
        supports,
        sources: members.flatMap(member => {
          if (!member.instance || !member.definition) return [];
          const roles = [];
          if (isActive(member.definition)) roles.push('active');
          if (isPersistent(member.definition)) roles.push('persistent');
          if (isSupport(member.definition)) roles.push('support');
          return roles.map(role => sourceRecord({
            slot, item, group, socketIndex: member.socketIndex, instance: member.instance,
            definition: member.definition, role, reason: member.reason,
          }));
        }),
      });
    }
  }
  for (const [slot, members] of Object.entries(crossSupports)) {
    if (!members.length) continue;
    for (const group of groups.filter(entry => entry.equipmentSlot === slot)) {
      for (const member of members) {
        if (!group.supports.some(entry => entry.instance?.id === member.instance?.id)) {
          group.supports.push(member);
        }
      }
    }
  }
  applySupportedGemBonuses(groups);
  return groups;
}

export function activeGemGroups(state) {
  return equippedGemGroups(state).filter(group => group.active.length > 0);
}

export function supportedActiveGems(group, canSupportGem) {
  return group.active.flatMap(active => group.supports.map(support => {
    const reason = canSupportGem && !canSupportGem(support.definition, active.definition) ?
      '不支持当前主动技能' : support.reason;
    return {
      activeInstanceId: active.instance?.id ?? null,
      supportInstanceId: support.instance?.id ?? null,
      activeDefinitionId: active.definition?.id ?? null,
      supportDefinitionId: support.definition?.id ?? null,
      source: sourceRecord({
        slot: group.equipmentSlot,
        item: {id: group.itemId},
        group,
        socketIndex: support.socketIndex,
        instance: support.instance,
        definition: support.definition,
        role: 'support',
        supportedInstanceId: active.instance?.id ?? null,
        reason,
      }),
      valid: !reason,
      reason,
    };
  }));
}

export function activeGemOrder(state) {
  return activeGemGroups(state).flatMap(group => group.active.map(active => ({
    ...active,
    groupId: group.id,
    equipmentSlot: group.equipmentSlot,
    groupStart: group.start,
    order: [equipmentOrder.indexOf(group.equipmentSlot), active.socketIndex, group.start],
    supports: group.supports,
  })));
}

export function validateGemLoadout(state) {
  const seen = new Map();
  for (const group of equippedGemGroups(state)) {
    for (const member of group.members) {
      if (!member.instance) {
        if (member.reason) throw Error(member.reason);
        continue;
      }
      const previous = seen.get(member.instance.id);
      if (previous) throw Error('宝石实例重复引用：' + member.instance.id);
      seen.set(member.instance.id, group.itemId + ':' + member.socketIndex);
      if (!member.definition) throw Error('宝石定义不存在：' + member.instance.definitionId);
    }
  }
  return true;
}
