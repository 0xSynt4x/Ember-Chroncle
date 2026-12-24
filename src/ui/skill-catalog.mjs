import {SLOTS} from '../core/data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {itemSupportGems} from '../items/pob-mods.mjs';
import {gemDefinition, gemLevelCap} from '../skills/gem-instances.mjs';
import {equippedGemGroups} from '../skills/gem-loadout.mjs';
import {gemRequirementReason, gemRequirements, resolveGemLevel} from '../skills/gem-levels.mjs';
import {resolvePobSupportGroup} from '../skills/pob-support-eligibility.mjs';
import {POB_SUPPORT_SECONDARY, POB_SUPPORT_TRIGGERS} from '../skills/pob-support-link-rules.mjs';
import {POB_PERSISTENT_EFFECT_GEMS} from '../skills/pob-persistent-effect-rules.mjs';
import {
  POB_CATALOG_DEFINITIONS, SKILLS, SUPPORTS, pobGemDisplayName, pobSupportDefinition,
  skillForId, skillWeaponReason,
} from '../skills/skill-data.mjs';

export const escapeSkillText = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[character]));
const numbers = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:3});
export const skillNumber = value => numbers.format(value);
export const slotNames = new Map(SLOTS.map(slot => [slot.id, slot.name]));
export const codexRoles = {
  active:'主动', persistent:'持续 / 保留', support:'辅助', minion:'召唤', trigger:'触发', automation:'自动化', vaal:'瓦尔',
};
const tagNames = {
  intelligence:'智慧', dexterity:'敏捷', strength:'力量', grants_active_skill:'主动', support:'辅助',
  projectile:'投射物', spell:'法术', area:'范围', fire:'火焰', vaal:'瓦尔', cold:'冰霜', nova:'新星',
  attack:'攻击', melee:'近战', movement:'位移', travel:'旅行', slam:'猛击', channelling:'引导',
  lightning:'闪电', critical:'暴击', duration:'持续时间', physical:'物理', warcry:'战吼', strike:'打击',
  random_element:'随机元素', bow:'弓', guard:'守护', minion:'召唤', chaos:'混沌', low_max_level:'低等级上限',
  trap:'陷阱', curse:'诅咒', hex:'咒术', mark:'印记', chaining:'连锁', arcane:'秘术', aura:'光环',
  totem:'图腾', mine:'地雷', trigger:'触发', exceptional:'特殊', blink:'闪现', orb:'法球', herald:'捷',
  retaliation:'反击', golem:'魔像', brand:'烙印', stance:'姿态', link:'连接', blessing:'祝福', banner:'旗帜', pact:'契约',
};
const attributes = [
  ['strength', 'str', 'red', '力量', '#ff9289'],
  ['dexterity', 'dex', 'green', '敏捷', '#80dfa5'],
  ['intelligence', 'int', 'blue', '智慧', '#86beff'],
];
const supports = new Map(SUPPORTS.map(gem => [gem.id, gem]));
const skills = new Map(SKILLS.map(gem => [gem.id, gem]));
const persistent = new Map(POB_PERSISTENT_EFFECT_GEMS.map(gem => [gem.id, gem]));
const automation = new Set(['Automation', 'Autoexertion', 'Spellslinger']);

function catalogEntry(definition) {
  const {id, roles, effectId} = definition;
  const data = GEM_LEVEL_DATA[id];
  const support = roles.includes('support') ? pobSupportDefinition(id) : null;
  const runtimeId = support?.id ?? id;
  const project = support ? supports.get(runtimeId) : skills.get(id) ?? persistent.get(id);
  const tags = [...new Set([...definition.tags, ...(project?.tags ?? [])].map(tag => tagNames[tag] ?? tag))];
  const categories = [...roles];
  const automatic = automation.has(effectId) || POB_SUPPORT_TRIGGERS.has(effectId)
    || POB_SUPPORT_SECONDARY[effectId]?.isTrigger || data.addSkillTypes?.includes('Triggered');
  if (tags.includes('召唤') || data.skillTypes.some(type => type === 'Minion' || type === 'CreatesMinion')) categories.push('minion');
  if (tags.includes('触发') || automatic || data.skillTypes.includes('Triggered')) categories.push('trigger');
  if (automatic) categories.push('automation');
  if (tags.includes('瓦尔') || data.skillTypes.includes('Vaal')) categories.push('vaal');
  const role = support ? 'support' : roles.includes('persistent') ? 'persistent' : 'active';
  const label = pobGemDisplayName(id, role);
  const name = label.startsWith('PoB ') ? definition.name : label;
  const roleLabel = roles.includes('support') && roles.includes('active') ? '辅助 · 授予主动' : codexRoles[role];
  const icon = project?.icon ?? (categories.includes('minion') ? 'ghost' : tags.includes('攻击') ? 'swords' : 'spark');
  const search = [id, runtimeId, name, definition.name, effectId, data.secondaryEffectId, ...definition.tags,
    ...tags, ...categories.map(category => codexRoles[category]), ...data.skillTypes].join(' ').toLowerCase();
  return {id, runtimeId, definition, project, support, data, role, roleLabel, tags, categories, name, icon, search,
    reservationGem:persistent.get(id), trainingCap:gemLevelCap(id)};
}

// The formal ID labels a card. Some support commands and item affixes use a
// project ID for that same effect. Both resolve to this one catalogue entry.
export const skillCatalog = POB_CATALOG_DEFINITIONS.map(catalogEntry);
const byId = new Map(skillCatalog.map(entry => [entry.id, entry]));
for (const entry of skillCatalog) byId.set(entry.runtimeId, entry);
export const codexEntry = id => byId.get(id);

export function skillPalette(id, requirements) {
  const entry = codexEntry(id);
  const weights = entry?.data.sourceGem.requirements;
  const current = attributes.filter(([key]) => requirements[key] > 0);
  // Low-level requirements may round down to zero. Keep the source attribute
  // split for those levels. White gems with no requirements remain neutral.
  const selected = current.length ? current : attributes.filter(([, key, color]) =>
    entry?.definition.attributeColors.length && (weights ? weights[key] > 0 : entry.definition.attributeColors.includes(color)));
  const colors = selected.map(row => row[4]);
  const first = colors[0] ?? '#cfdae4';
  const spectrum = colors.length > 1 ? 'linear-gradient(115deg,' + colors.join(',') + ')' : 'linear-gradient(' + first + ',' + first + ')';
  return {
    key:selected.map(row => row[2]).join(' ') || 'white',
    label:selected.map(row => row[3]).join(' / ') || '无属性需求',
    style:'--skill-color:' + first + ';--skill-spectrum:' + spectrum,
  };
}

const rejectedReasons = {
  duplicate:'同名辅助已由更高等级、品质或更早孔位提供', superseded:'已由同组高阶辅助替代',
  incompatible:'不支持同组技能', 'missing-partner':'同组缺少配对技能', 'trigger-conflict':'同组触发条件冲突',
  unavailable:'辅助当前不可用',
};

function copyFor(state, stats, instance, member, location) {
  const entry = codexEntry(instance.definitionId);
  if (!entry) return null;
  const equipped = Boolean(member);
  const runtime = state.gemRuntime?.[instance.id];
  const status = equipped ? stats.persistentSkillStatus?.[instance.id] : undefined;
  const info = resolveGemLevel(entry.id, instance.level, stats, equipped);
  const level = status?.level ?? info.level;
  const requiredLevel = entry.reservationGem ? level : instance.level;
  const qualityBonus = member?.qualityBonus ?? 0;
  const quality = instance.quality + qualityBonus;
  const pool = status?.pool ?? runtime?.reservationPool ?? 'mana';
  const requirement = gemRequirementReason(state, entry.id, stats, requiredLevel);
  let reason = '';
  if (equipped) {
    reason = status?.pauseReason || stats.inactiveEquipment?.[member.equipmentSlot]?.reason || member.reason || requirement;
    if (entry.reservationGem && pool === 'none') reason = '已停用';
    if (!reason && !entry.support && !entry.reservationGem) {
      const skill = skillForId(entry.id);
      if (skill) reason = skillWeaponReason(skill, stats.activeEquipment ?? state.equipment);
    }
  }
  return {entry, instance, member, equipped, location, runtime, status, pool, level, requiredLevel,
    quality, qualityBonus, reason, requirement, targets:[], rejected:[]};
}

function linkGroup(state, group, copies) {
  const installed = group.members.map(member => copies.get(member.instance?.id)).filter(Boolean);
  const active = installed.filter(copy => !copy.entry.support);
  const linked = installed.filter(copy => copy.entry.support);
  if (!linked.length) return;
  const candidates = linked.map(copy => ({
    instanceId:copy.instance.id, definitionId:copy.entry.runtimeId, effectiveLevel:copy.level,
    quality:copy.quality, order:[copy.member.socketIndex], reason:copy.reason,
  }));
  for (const grant of itemSupportGems(state.equipment[group.equipmentSlot])) {
    candidates.push({definitionId:grant.id, effectiveLevel:grant.level, grant, order:[group.start]});
  }
  const hosts = active.map(copy => ({
    instanceId:copy.instance.id, definitionId:copy.entry.id, level:copy.level,
    weaponType:state.equipment.weapon?.weaponType,
  }));
  for (const result of resolvePobSupportGroup(hosts, candidates)) {
    const host = copies.get(result.active.instanceId);
    for (const {candidate} of result.links) {
      const copy = copies.get(candidate.instanceId);
      if (!copy) continue;
      if (host.reason) copy.rejected.push(host.entry.name + ' 暂停 · ' + host.reason);
      else copy.targets.push(host.entry.name);
    }
    for (const {candidate, reason} of result.rejected) {
      const copy = copies.get(candidate.instanceId);
      if (copy) copy.rejected.push(host.entry.name + ' · ' + (rejectedReasons[reason] ?? reason));
    }
  }
  for (const copy of linked) {
    if (!copy.reason && !copy.targets.length) copy.reason = copy.rejected[0] ?? '同组缺少主动技能';
  }
}

/** One read-only index per render, including distinct copies of the same gem. */
export function skillConfiguration(state, stats) {
  const groups = equippedGemGroups(state);
  const copies = new Map();
  const byDefinition = new Map();
  function add(instance, member, location) {
    const copy = copyFor(state, stats, instance, member, location);
    if (!copy) return;
    copies.set(instance.id, copy);
    if (!byDefinition.has(copy.entry.id)) byDefinition.set(copy.entry.id, []);
    byDefinition.get(copy.entry.id).push(copy);
  }
  for (const group of groups) {
    for (const member of group.members) {
      if (!member.instance) continue;
      const slot = slotNames.get(group.equipmentSlot) ?? group.equipmentSlot;
      add(member.instance, member, slot + ' · 第 ' + (member.socketIndex + 1) + ' 孔');
    }
    linkGroup(state, group, copies);
  }
  const inBag = new Map();
  for (const item of state.inventory ?? []) {
    item.sockets?.gemIds?.forEach((id, index) => {
      if (id) inBag.set(id, '行囊 · ' + item.name + ' · 第 ' + (index + 1) + ' 孔');
    });
  }
  for (const instance of Object.values(state.gemInstances ?? {})) {
    if (!copies.has(instance.id)) add(instance, null, inBag.get(instance.id) ?? '技能石仓库');
  }
  return {groups, copies, byDefinition};
}

export function codexCard(state, stats, configuration, entry, instanceId) {
  const copies = configuration.byDefinition.get(entry.id) ?? [];
  const copy = instanceId ? copies.find(item => item.instance.id === instanceId) : copies[0];
  if (instanceId && !copy) return null;
  const level = copy?.level ?? 1;
  const base = copy?.instance.level ?? 1;
  const requirements = gemRequirements(entry.id, copy?.requiredLevel ?? base, stats);
  const palette = skillPalette(entry.id, requirements);
  const equipped = Boolean(copy?.equipped);
  const reason = copy?.reason || copy?.requirement || gemRequirementReason(state, entry.id, stats, base)
    || (entry.role === 'active' && entry.project?.weapons ? skillWeaponReason(entry.project, {weapon:state.equipment.weapon}) : '');
  let status = copy ? '未装配' : '未持有';
  if (equipped) status = entry.support ? '已连接' : '已装配';
  if (equipped && reason) status = reason === '已停用' ? '已停用' : '已暂停';
  return {entry, copies, copy, level, base, requirements, palette, equipped, reason, status,
    xp:copy?.instance.xp ?? 0, quality:copy?.quality ?? 0};
}
