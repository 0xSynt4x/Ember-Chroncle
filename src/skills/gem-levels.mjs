import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {ANCESTRAL_TOTEMS,ancestorTotemLevel} from './ancestral-totems.mjs';
// Registers the restored Onslaught Support level rows into
// GEM_LEVEL_DATA before the modifier map below is built.
import './restored-319-gems.mjs';

// All importers use the same names for equipment, uniques and corruption.
const tags = {
  AoE:'范围', Attack:'攻击', Aura:'光环', Bow:'弓', Chaos:'混沌', Cold:'冰霜',
  Critical:'暴击', Curse:'诅咒', Dexterity:'敏捷', Duration:'持续', Elemental:'元素', Fire:'火焰',
  Herald:'捷', Intelligence:'智慧', Lightning:'闪电', Melee:'近战', Minion:'召唤生物',
  Mine:'地雷', Physical:'物理', Projectile:'投射物', Spell:'法术', Strength:'力量',
  Trap:'陷阱', Warcry:'战吼', 'Trap or Mine':'陷阱或地雷', Vaal:'瓦尔',
};
const rules = new Map();
const labels = new Map();
const gems = {...GEM_LEVEL_DATA};
// Ancestral totems restored from 3.19 have no imported level rows;
// register their tags/cap so gem-level bonus rules cover them, and
// resolve cost/requirements from their own level table below.
for (const totem of Object.values(ANCESTRAL_TOTEMS))
  gems[totem.id] = {tags: totem.gemTags, cap: 20};
// Warcry gems are ordinary GEM_LEVEL_DATA entries (pob-*-cry); the old
// pob-warcry-data phantom entries keyed by source name are gone.
const modifiers = new Map(Object.keys(gems).map(id => [id, {socketed:[], global:[]}]));

function matchesTag(gem, tag) {
  if (tag === 'Elemental') return gem.tags.some(type => ['cold','fire','lightning'].includes(type));
  if (tag === 'AoE') return gem.tags.includes('area');
  if (tag === 'Trap or Mine') return gem.tags.includes('trap') || gem.tags.includes('mine');
  return gem.tags.includes(tag.toLowerCase());
}

function register(scope, tag, kind) {
  const name = [scope, tag, kind, 'Gems'].filter(Boolean).join(' ');
  const stat = scope.toLowerCase() + tag.replace(' or ', 'Or').replaceAll(' ', '') + kind + 'GemLevel';
  const category = kind === 'Skill' ? '主动技能' : kind === 'Support' ? '辅助' : '';
  const required = tags[tag] ? [tag] : tag.split(' ').filter(Boolean);
  const type = required.map(part => tags[part]).join('');
  for (const [id, gem] of Object.entries(gems)) {
    if (kind === 'Skill' && !gem.tags.includes('grants_active_skill')) continue;
    if (kind === 'Support' && !gem.tags.includes('support')) continue;
    if (!required.every(part => matchesTag(gem, part))) continue;
    const fields = modifiers.get(id);
    (scope === 'Socketed' ? fields.socketed : fields.global).push(stat);
  }
  rules.set(name.toLowerCase(), stat);
  labels.set(stat, `${scope === 'Socketed' ? '插槽内' : '所有'}${type}${category}宝石等级`);
}

for (const tag of ['', ...Object.keys(tags)]) {
  register('Socketed', tag, '');
  register('all', tag, 'Skill');
}
register('Socketed', '', 'Skill');
register('Socketed', '', 'Support');
for (const tag of ['Fire','Cold','Lightning','Physical','Chaos']) register('all', `${tag} Spell`, 'Skill');
for (const tag of ['Critical','Elemental']) register('all', tag, 'Support');
const spectreLevelStat = 'allRaiseSpectreGemLevel';
rules.set('all raise spectre gems', spectreLevelStat);
labels.set(spectreLevelStat, '所有召唤幽魂宝石等级');
modifiers.get('raise-spectre').global.push(spectreLevelStat);

// Curse supports are socketed as curse-support-<id> while their PoB level
// data is keyed mechanic-curse-<id>; alias them so curse gem level bonuses
// (e.g. allCurseSkillGemLevel) apply to the socketed support.
for (const id of Object.keys(gems)) {
  if (!id.startsWith('mechanic-curse-')) continue;
  const alias = 'curse-support-' + id.slice('mechanic-curse-'.length);
  gems[alias] = gems[id];
  modifiers.set(alias, modifiers.get(id));
}

export function gemLevelStat(line) {
  const match = /^([+-]?(?:#|\d+|\(\d+-\d+\)) )?to level of ((?:socketed|all) [a-z ]*gems)$/i.exec(line.trim());
  return match ? rules.get(match[2].toLowerCase()) ?? null : null;
}

export const gemLevelLabel = stat => labels.get(stat) ?? null;

function gemLevelRow(id, level, kind) {
  const source = GEM_LEVEL_DATA[id];
  if (!Object.hasOwn(GEM_LEVEL_DATA, id)) throw Error(`缺少 PoB 宝石${kind}数据：${id}`);
  if (!Number.isFinite(level)) throw Error(`宝石${kind}等级无效。`);
  const index = Math.max(0, Math.min(source.cap - 1, Math.trunc(level) - 1));
  return {source, index};
}

export function gemTrainingCap(id) {
  const naturalMaxLevel=GEM_LEVEL_DATA[id]?.naturalMaxLevel;
  return Number.isInteger(naturalMaxLevel)?Math.min(20,naturalMaxLevel):20;
}

const isAncestralTotem = id => Object.hasOwn(ANCESTRAL_TOTEMS, id);

// Empower / Enhance (and Eclipse / awakened variants): the level and
// quality a linked support grants its supported active skill gems,
// read straight from the support's PoB level row at its effective
// level. Level 1 Empower/Enhance grant nothing; level 3 grants
// +2 levels / +16% quality. Requirements never read these bonuses.
export function supportedActiveGemBonuses(id, level = 1) {
  const rows = GEM_LEVEL_DATA[id]?.sourceLevelRows;
  if (!rows?.length || !Number.isFinite(level)) return {level: 0, quality: 0};
  const index = Math.max(0, Math.min(rows.length - 1, Math.trunc(level) - 1));
  const values = rows[index]?.statValues ?? {};
  return {
    level: values['supported_active_skill_gem_level_+'] || 0,
    quality: values['supported_active_skill_gem_quality_%'] || 0,
  };
}

// Empower / Enhance / Enlighten quality: 5% increased local gem
// experience gain per quality point, so a 20% quality copy trains
// twice as fast. Quality stats truncate per point before adding
// (poe-calctools.lua), matching pob-support-runtime. The factor
// belongs to the exceptional gem itself, never to the supported
// skill, and multiplies socket XP lines (Dialla's Malefaction).
export function localGemExperienceFactor(id, quality = 0) {
  const perPoint = GEM_LEVEL_DATA[id]?.sourceSkillDefinition
    ?.qualityStats?.value?.['local_gem_experience_gain_+%'];
  if (!Number.isFinite(perPoint) || !(quality > 0)) return 1;
  return 1 + Math.trunc(perPoint * quality) / 100;
}

export function gemManaCost(id, level = 1) {
  if (!id) return 0;
  if (isAncestralTotem(id)) return ancestorTotemLevel(id, level).manaCost;
  const {source, index} = gemLevelRow(id, level, '消耗');
  return source.sourceLevelRows?.[index]?.sourceFields?.cost?.Mana ?? source.manaCosts?.[index] ?? 0;
}

export function gemSupportManaMultiplier(id, level = 1) {
  const {source, index} = gemLevelRow(id, level, '消耗');
  if (!source.tags.includes('support')) return 1;
  const multiplier = source.sourceLevelRows?.[index]?.sourceFields?.manaMultiplier ?? source.manaMultipliers?.[index];
  return Number.isFinite(multiplier) ? 1 + multiplier / 100 : 1;
}

export function gemAddedDamageEffectiveness(id, level = 1) {
  if (!id) return 0;
  if (isAncestralTotem(id)) return ancestorTotemLevel(id, level).damagePct / 100;
  const {source, index} = gemLevelRow(id, level, '附加伤害效用');
  if (source.addedDamageEffectiveness) return source.addedDamageEffectiveness[index];
  // Traps/mines/banners restored after the legacy import carry no
  // addedDamageEffectiveness column; their PoB level rows do. Mirror
  // CalcOffence: grantedEffectLevel.damageEffectiveness or 1.
  const rows = source.sourceLevelRows;
  if (!Array.isArray(rows) || rows.length !== source.cap)
    throw Error(`缺少 PoB 宝石附加伤害效用数据：${id}`);
  return rows[index]?.sourceFields?.damageEffectiveness ?? 1;
}

export function resolveGemLevel(id, base, stats, socketed) {
  const fields = modifiers.get(id);
  if (!fields) return {base, bonus:0, level:base, cap:20};
  const cap = gems[id].cap;
  let bonus = 0;
  for (const field of fields.global) bonus += stats[field] || 0;
  if (socketed) {
    for (const field of fields.socketed) bonus += stats[field] || 0;
  }
  bonus = Math.trunc(bonus);
  return {base, bonus, level:Math.max(1, Math.min(cap, base + bonus)), cap};
}

// Real socketed supports use their own trained level plus local/global
// modifiers. Item-granted supports keep the level printed on the item.
export function gemMemberEffectLevel(member, stats = {}) {
  const base=member.instance.level+(member.levelBonus||0);
  if(member.sourceKind&&member.sourceKind!=='cross')return base;
  return resolveGemLevel(member.definition.id,base,stats,true).level;
}

export function gemRequirements(id, level, stats) {
  if (isAncestralTotem(id)) {
    const row = ancestorTotemLevel(id, level);
    const multiplier = Math.max(0, 1 + (stats?.globalAttributeRequirementsPct || 0));
    return {level: row.levelRequirement,
      strength: Math.floor(row.strength * multiplier), dexterity: 0, intelligence: 0};
  }
  const source = GEM_LEVEL_DATA[id];
  if (!source) return {level:0, strength:0, dexterity:0, intelligence:0};
  const index = Math.max(0, Math.min(source.cap - 1, Math.trunc(level || 1) - 1));
  const attributes = source.levelRows?.[index]?.attributes ?? source.attributeRequirements?.[index]
    ?? {strength:0,dexterity:0,intelligence:0};
  const multiplier = Math.max(0, 1 + (stats?.globalAttributeRequirementsPct || 0));
  return {
    level:source.requirements?.[index] ?? 0,
    ...Object.fromEntries(Object.entries(attributes).map(([key, value]) => [key, Math.floor(value * multiplier)])),
  };
}

// The trained level of the socketed copy of a definition, ignoring
// every level bonus. The s.gems projection folds local socket bonuses
// into its level, so requirement checks must not read it directly.
export function gemBodyLevel(s, id) {
  for (const slot of ['weapon','offhand','helmet','body','gloves','boots','belt','amulet','ring1','ring2']) {
    const item = s?.equipment?.[slot];
    for (const instanceId of item?.sockets?.gemIds ?? []) {
      const instance = instanceId
        ? s.gemInstances?.[instanceId] ?? s.sharedGemInstances?.[instanceId] : null;
      if (instance?.definitionId === id) return instance.level;
    }
  }
  return s?.gems?.[id]?.level ?? 1;
}

export function gemRequirementReason(s, id, stats, level = gemBodyLevel(s, id)) {
  const required = gemRequirements(id, level, stats);
  if (s.level < required.level) return '角色等级' + required.level + '，当前等级' + s.level;
  if (!stats || !['strength','dexterity','intelligence'].every(key => Number.isFinite(stats[key]))) return '';
  for (const [key, label] of [['strength','力量'],['dexterity','敏捷'],['intelligence','智慧']]) {
    if (stats[key] < required[key]) return label + ' ' + required[key] + '，当前 ' + stats[key];
  }
  return '';
}
