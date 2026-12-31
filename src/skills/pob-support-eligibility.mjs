import {POB_ACTIVE_GEMS} from '../data/pob-active-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {
  POB_SUPPORT_GEM_ONLY, POB_SUPPORT_SECONDARY, POB_SUPPORT_SUPERSEDES,
  POB_SUPPORT_TRIGGERS, POB_SUPPORT_WEAPONS,
} from './pob-support-link-rules.mjs';

// Normal callers pass the source object directly. Keep its identity so that
// the active catalog can supply the weapon table omitted by the level import.
const weaponsBySource = new WeakMap();
const weaponsByEffect = new Map(POB_ACTIVE_GEMS.map(gem => [gem.effectId, gem.weaponRequirements?.weaponTypes ?? []]));
for (const gem of Object.values(GEM_LEVEL_DATA)) {
  if (gem.sourceSkillDefinition && weaponsByEffect.has(gem.effect)) {
    weaponsBySource.set(gem.sourceSkillDefinition, weaponsByEffect.get(gem.effect));
  }
}

function weaponFamily(type) {
  return type.replace(/^(Thrusting )?(One|Two) Handed /, '').toLowerCase();
}

function weaponCompatible(effectId, source, types) {
  // Fissure has the same restriction marker as Trauma, without a separate
  // weaponTypes table in sup_str.lua.
  const allowed = effectId === 'SupportFissure' ? POB_SUPPORT_WEAPONS.SupportTrauma : POB_SUPPORT_WEAPONS[effectId];
  if (!allowed) return true;
  const activeWeapons = source.weaponTypes ?? source.weaponRequirements?.weaponTypes ?? weaponsBySource.get(source);
  const equipped = source.equippedWeaponTypes ?? (source.weaponType ? [source.weaponType] : []);
  // Rune Daggers count as Daggers for weapon-restricted supports.
  const accepts = type => allowed.includes(type)
    || (type === 'Rune Dagger' || type === 'rune_dagger') && allowed.includes('Dagger')
    || allowed.some(value => weaponFamily(value) === type);
  if (source.countsAsAll1H && allowed.some(type => /One Handed|Claw|Dagger/.test(type))) return true;
  if (equipped.length && !equipped.some(accepts)) return false;
  if (types.has('SkillGrantedBySupport') && equipped.length) return true;
  // A raw type-only query can check compatibility without an actor or weapon.
  return activeWeapons === undefined || activeWeapons.some(accepts);
}

function matchesTypeExpression(expression, skillTypes, minionSkillTypes) {
  const stack = [];
  for (const type of expression) {
    if (type === 'NOT') {
      if (stack.length === 0) return false;
      stack[stack.length - 1] = !stack[stack.length - 1];
    } else if (type === 'AND' || type === 'OR') {
      if (stack.length < 2) return false;
      const right = stack.pop();
      const left = stack.pop();
      stack.push(type === 'AND' ? left && right : left || right);
    } else {
      stack.push(skillTypes.has(type) || minionSkillTypes?.has(type) || false);
    }
  }
  // CalcTools.lua ORs all results remaining on the postfix stack.
  return stack.some(Boolean);
}

function validSupport(definition) {
  const source = definition?.sourceSkillDefinition;
  return source?.support && !source.unsupported && definition.sourceGem?.phaseStatus === 'in-scope'
    && [definition.requireSkillTypes, definition.excludeSkillTypes, definition.addSkillTypes].every(Array.isArray);
}

function acceptsTypes(rule, skillTypes, minionTypes) {
  const source = rule.sourceSkillDefinition ?? rule;
  // 3.19 Archmage supports Brand and Orb skills; the locked snapshot's
  // exclude list carries the later Brand/Orb exclusion, so drop just
  // those two entries for Archmage and keep every other exclusion.
  const exclude = rule.effect === 'SupportArchmage'
    ? rule.excludeSkillTypes.filter(type => type !== 'Brand' && type !== 'Orb')
    : rule.excludeSkillTypes;
  return !matchesTypeExpression(exclude, skillTypes)
    && (!rule.requireSkillTypes.length || matchesTypeExpression(rule.requireSkillTypes, skillTypes,
      source.ignoreMinionTypes ? undefined : minionTypes));
}

function supportRole(definition, types, minionTypes, active, candidate = {}) {
  if (active.cannotBeSupported || !validSupport(definition)) return null;
  const effect = definition.effect;
  const fromItem = candidate.grant || candidate.fromItem || definition.sourceSkillDefinition.fromItem;
  if (fromItem && active.fromItem && !candidate.appliesToGrantedSkills) return null;
  if (POB_SUPPORT_GEM_ONLY.has(effect) && (active.fromItem || active.gemData === false || active.isGem === false)) return null;
  if (!weaponCompatible(effect, active, types)) return null;
  if (effect === 'SupportMirageArcher' && active.weaponType && active.weaponType !== 'bow') return null;
  if (definition.sourceSkillDefinition.stats.includes('disable_skill_if_melee_attack') && types.has('Attack')
    && types.has('Melee') && !types.has('RangedAttack') && !types.has('SummonsTotem')) return null;
  if (effect === 'SupportCastWhenDamageTaken' && Number.isFinite(active.levelRequirement)) {
    const level = Math.min(definition.cap, Math.max(1, Math.trunc(active.supportLevel ?? candidateLevel(candidate))));
    const limit = definition.sourceLevelRows[level - 1]?.statValues.local_support_gem_max_skill_level_requirement_to_support;
    if (!(active.levelRequirement <= limit)) return null;
  }
  if (POB_SUPPORT_TRIGGERS.has(effect) && (active.isMinion || types.has('Vaal') || types.has('Channel') || types.has('HasReservation'))) return null;
  if (acceptsTypes(definition, types, minionTypes)) return 'primary';
  const secondary = POB_SUPPORT_SECONDARY[effect];
  if (!secondary || !acceptsTypes(secondary, types, minionTypes)) return null;
  if (secondary.isTrigger && (active.isMinion || types.has('Vaal') || types.has('Channel') || types.has('HasReservation'))) return null;
  return 'secondary';
}

/** A single socket can qualify on either side of a paired support. */
export function pobSupportEligible(definition, activeSkillTypes, activeSource = {}) {
  return Boolean(supportRole(definition, new Set(activeSkillTypes), new Set(activeSource.minionSkillTypes), activeSource));
}

function candidateLevel(candidate) {
  return candidate.effectiveLevel ?? candidate.level ?? candidate.grant?.level ?? candidate.member?.instance?.level ?? 1;
}

function candidateQuality(candidate) {
  if (candidate.grant) return 0;
  return candidate.quality ?? ((candidate.member?.instance?.quality ?? 0) + (candidate.member?.qualityBonus ?? 0));
}

function compareCandidateOrder(left, right) {
  const leftOrder = Array.isArray(left.order) ? left.order : [left.order ?? 0];
  const rightOrder = Array.isArray(right.order) ? right.order : [right.order ?? 0];
  for (let index = 0; index < Math.min(leftOrder.length, rightOrder.length); index++) {
    const difference = leftOrder[index] - rightOrder[index];
    if (difference !== 0) return difference;
  }
  return leftOrder.length - rightOrder.length;
}

/** Resolve one active independently. Keep input identities for socket/affix and XP consumers. */
export function resolvePobSupportLinks(activeSkillTypes, candidates, activeSource = {}) {
  const byEffect = new Map();
  const rejected = [];
  const ordered = candidates.map((candidate, index) => ({candidate, index}))
    .sort((left, right) => compareCandidateOrder(left.candidate, right.candidate) || left.index - right.index);
  for (const entry of ordered) {
    const {candidate} = entry;
    const definition = GEM_LEVEL_DATA[candidate.definitionId];
    if (!validSupport(definition) || candidate.disabled || candidate.reason || activeSource.cannotBeSupported
      || !Number.isFinite(candidateLevel(candidate)) || candidateLevel(candidate) < 1) {
      rejected.push({candidate, reason: candidate.reason || 'unavailable'});
      continue;
    }
    const previous = byEffect.get(definition.effect)?.candidate;
    const level = candidateLevel(candidate);
    if (previous && (candidateLevel(previous) > level || (candidateLevel(previous) === level
      && candidateQuality(previous) >= candidateQuality(candidate)))) {
      rejected.push({candidate, reason: 'duplicate'});
      continue;
    }
    if (previous) rejected.push({candidate: previous, reason: 'duplicate'});
    byEffect.set(definition.effect, {...entry, definition});
  }
  for (const effect of byEffect.keys()) {
    const base = POB_SUPPORT_SUPERSEDES[effect];
    if (byEffect.has(base)) {
      rejected.push({candidate: byEffect.get(base).candidate, reason: 'superseded'});
      byEffect.delete(base);
    }
  }
  const supports = [...byEffect.values()].sort((left, right) =>
    compareCandidateOrder(left.candidate, right.candidate) || left.index - right.index);
  const types = new Set(activeSkillTypes);
  const minionTypes = new Set(activeSource.minionSkillTypes);
  const roleFor = entry => supportRole(entry.definition, types, minionTypes, activeSource, entry.candidate);
  // CalcActiveSkill.lua adds types before the final exclusion check. A later
  // totem can enable a trap, which can in turn enable Multiple Traps.
  let size;
  do {
    size = types.size;
    for (const entry of supports) {
      const role = roleFor(entry);
      if (!role) continue;
      const rule = role === 'secondary' ? POB_SUPPORT_SECONDARY[entry.definition.effect] : entry.definition;
      for (const type of rule.addSkillTypes) types.add(type);
    }
  } while (size !== types.size);
  const links = [];
  for (const entry of supports) {
    const {candidate, definition} = entry;
    const role = roleFor(entry);
    if (!role) {
      rejected.push({candidate, reason: 'incompatible'});
      continue;
    }
    links.push({candidate, effectId: definition.effect, role, quality: candidateQuality(candidate)});
  }
  return {links, rejected, skillTypes: [...types]};
}

export function resolvePobSupportCandidates(activeSkillTypes, candidates, activeSource = {}) {
  return resolvePobSupportLinks(activeSkillTypes, candidates, activeSource).links.map(link => link.candidate);
}

/** Pass all active/persistent members in the same socket group, including their instance IDs. */
export function resolvePobSupportGroup(actives, candidates) {
  const group = actives.map(active => {
    const data = GEM_LEVEL_DATA[active.definitionId];
    const source = active.source ?? data?.sourceSkillDefinition ?? {};
    const level = active.level ?? 1;
    const activeSource = {
      ...source, ...active,
      weaponTypes: active.weaponTypes ?? source.weaponTypes ?? weaponsBySource.get(source),
      levelRequirement: active.levelRequirement ?? data?.sourceLevelRows[level - 1]?.levelRequirement,
    };
    const skillTypes = activeSource.skillTypes ?? [];
    const available = candidates.filter(candidate => candidate.instanceId !== active.instanceId || !candidate.instanceId);
    return {active, activeSource, available, ...resolvePobSupportLinks(skillTypes, available, activeSource)};
  });
  // Remove orphaned pairs before recalculating types, or a missing trigger
  // partner could leave a phantom Cooldown/Triggered on the linked spell.
  let removed;
  do {
    removed = false;
    const invalid = group.map(member => {
      const triggers = member.links.filter(link => POB_SUPPORT_TRIGGERS.has(link.effectId)
        || (link.role === 'secondary' && POB_SUPPORT_SECONDARY[link.effectId].isTrigger));
      return member.links.flatMap(link => {
        if (triggers.length > 1 && triggers.includes(link)) return [{candidate: link.candidate, reason: 'trigger-conflict'}];
        if (!POB_SUPPORT_SECONDARY[link.effectId]) return [];
        const partners = group.filter(other => other !== member && other.links.some(otherLink =>
          otherLink.candidate === link.candidate && otherLink.role !== link.role));
        link.partnerIds = partners.map(other => other.active.instanceId);
        return partners.length ? [] : [{candidate: link.candidate, reason: 'missing-partner'}];
      });
    });
    for (const [index, member] of group.entries()) {
      if (!invalid[index].length) continue;
      removed = true;
      member.available = member.available.filter(candidate => !invalid[index].some(entry => entry.candidate === candidate));
      const resolved = resolvePobSupportLinks(member.activeSource.skillTypes, member.available, member.activeSource);
      const previous = member.rejected.filter(entry => !member.available.includes(entry.candidate));
      Object.assign(member, resolved, {rejected: [...previous, ...invalid[index], ...resolved.rejected]});
    }
  } while (removed);
  return group.map(({active, links, rejected, skillTypes}) => ({active, links, rejected, skillTypes}));
}
