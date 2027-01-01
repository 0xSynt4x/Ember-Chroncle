import {baseDefinition} from './item-bases.mjs';
import {mergeStatValue} from '../core/util.mjs';
import {SKILLS} from '../core/data.mjs';
import {validateSockets} from './sockets.mjs';
import {syncUniqueSockets} from './unique-sockets.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {POB_UNIQUE_BY_ID} from './unique-index.mjs';
import {uniqueLineStats, conditionalUniqueLineStats} from './unique-effects.mjs';
import {pobModStats, pobSpecialModsForItem, makePobMod, pobModText, pobMod} from './pob-mods.mjs';
import {ascLineStats} from '../game/ascendancy-effects.mjs';
import {exertingWarcryCount, recentWarcryCount} from '../skills/active-effects.mjs';
import {UNIQUE_LINE_NOTES, EXCLUDED_UNIQUE_IDS} from '../data/unique-line-registry.mjs';
import {post319UniqueVersion} from '../data/version-exclusions.mjs';
import {uniqueDisplayName, translatedLineText, officialModLine} from './equipment-text.mjs';
export {uniqueDisplayName, itemDisplayName} from './equipment-text.mjs';
export {POB_UNIQUES, POB_UNIQUE_SOURCE, POB_UNIQUE_UNSUPPORTED} from '../data/pob-unique-data.mjs';

const byId = POB_UNIQUE_BY_ID;
// 掉落池语义（用户 2026-12-26 拍板，2026-12-27 修订）：传奇全部接入进
// 常规掉落池，不再按 restricted 挡件；例外两类整件不掉落：含位移
// （本游戏不做系统）词条的（注册表 EXCLUDED_UNIQUE_IDS，13 件；陷阱/
// 地雷/旗帜已实施，相关 13 件 2026-12-27 恢复进池），
// 与 3.20+ 新增的（version-exclusions 名单，用户只玩到 3.19）。掉落、
// 王座兑换 legendChoices、远古石/污秽神话石/机会石都走 pobUniquesFor(Slot)
// 的 ordinary 池，追猎奖励名单由测试保证不在排除名单内。
// def.restricted/restrictions 保留，只作来源说明；已有存档的 3.20+ 装备
// 不强制删除，只封获取入口。
const excludedUniqueIds = new Set(EXCLUDED_UNIQUE_IDS);
export function uniqueInDropPool(def) {
  return !!def && !excludedUniqueIds.has(def.id) &&
    !post319UniqueVersion(def.english);
}

// 词条标注（注册表驱动，口径见 src/data/unique-line-registry.mjs 头注）：
// 生效/纯外观 flavour 不标（note 为 null），工艺系统标「工艺系统未开放」，
// 未实现标「未生效」，不做系统标「本游戏不做X」。注册表缺失/过期时回退
// 旧口径（未映射标未生效）。
const NOTE_BY_CODE = {
  x: '未生效', c: '工艺系统未开放', v: '本游戏不做位移',
};
export function uniqueLineAnnotation(def, index) {
  const code = UNIQUE_LINE_NOTES[def?.id]?.[index];
  if (!code) return {code: def?.lines[index]?.mapped ? '.' : 'x', note: def?.lines[index]?.mapped ? null : '未生效'};
  return {code, note: NOTE_BY_CODE[code] ?? null};
}

// 整件不掉落的原因（图鉴展示用），在池内返回 null。
export function uniqueExclusionReason(def) {
  if (!def || uniqueInDropPool(def)) return null;
  const version = post319UniqueVersion(def.english);
  if (version) return `不掉落 · ${version} 新增，本作只到 3.19`;
  return '不掉落 · 本游戏不做位移';
}
const ordinary = POB_UNIQUES.filter(uniqueInDropPool);
const byBase = Map.groupBy(ordinary, def => def.baseId);
const bySlot = Map.groupBy(ordinary, def => def.slot);
const slotFor = slot => ['ring1', 'ring2'].includes(slot) ? 'ring' : slot;
const middle = () => .5;
const round = value => Math.round(value * 1e8) / 1e8;
const runtimeMappings = new Map([
  ['#% increased Area of Effect of Aura Skills', {
    keys:['auraAreaPct'], label:'光环技能范围', local:false, scale:.01,
  }],
  ['#% increased Attack Damage against Bleeding Enemies', {
    keys:['attackPct'], label:'对流血敌人的攻击伤害', local:false, scale:.01,
    attackOnly:true, condition:'enemyBleeding',
  }],
]);

// Generator-mapped lines whose attribute/ES gate the mapping dropped
// (Dendrobate dex/int gates, Mask of the Spirit Drinker ES gates):
// route them through the conditional channel, which reads the final
// panel, instead of granting them unconditionally.
const FINAL_GATED_LINE = /increased Damage with Poison if you have at least|increased Poison Duration if you have at least|Regenerate [\d.]+ Life per second if you have at least/;
function runtimeLine(line) {
  if (line.mapped && FINAL_GATED_LINE.test(line.text))
    return {...line, mapped: false};
  if (line.mapped) return line;
  const pattern = line.text
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, '#')
    .replace(/^(-?\d+(?:\.\d+)?)%/, '#%');
  const mapping = runtimeMappings.get(pattern);
  if (!mapping) return line;
  const numbers = line.ranges.length
    ? line.ranges.map((_, index) => ({index, factor:1}))
    : [{value:Number(line.text.match(/-?\d+(?:\.\d+)?(?=%)/)?.[0])}];
  return {...line, ...mapping, numbers, mapped:true};
}

export function pobUniqueDefinition(itemOrId) {
  return byId.get(typeof itemOrId === 'string' ? itemOrId : itemOrId?.uniqueId);
}

// Kalandra's Touch: the ring slot holding it reflects the opposite
// ring's modifiers (unique or rare alike). The mirror is a stat-only
// clone: socketed gems, consumed supports and abyss jewels are not
// copied (Kalandra's Touch has no socket), and left/right ring-slot
// lines evaluate against the slot Kalandra's Touch itself occupies.
// Two Kalandra's Touch reflect each other and grant nothing.
export function mirroredEquipment(s) {
  const equipment = s?.equipment ?? {};
  const isKalandra = item =>
    pobUniqueDefinition(item)?.english === "Kalandra's Touch";
  const {ring1, ring2} = equipment;
  if (isKalandra(ring1) === isKalandra(ring2)) return equipment;
  const slot = isKalandra(ring1) ? 'ring1' : 'ring2';
  const other = slot === 'ring1' ? ring2 : ring1;
  if (!other) return {...equipment, [slot]: null};
  const clone = {...other, id: other.id + ':mirror', slot,
    mirroredSlot: slot, sockets: undefined, consumedSupports: undefined,
    abyssJewels: undefined};
  return {...equipment, [slot]: clone};
}

export function pobUniquesFor(baseId, level = 100) {
  return (byBase.get(baseId) ?? []).filter(def => def.dropLevel <= level);
}

const uniquesForSlotCache = new Map();
export function pobUniquesForSlot(slot, level = 100, weaponType) {
  const key = slotFor(slot) + '|' + level + '|' + (weaponType || '');
  let pool = uniquesForSlotCache.get(key);
  if (!pool) {
    pool = Object.freeze((bySlot.get(slotFor(slot)) ?? []).filter(def =>
      def.dropLevel <= level && (!weaponType || weaponType === def.weaponType)));
    uniquesForSlotCache.set(key, pool);
  }
  return pool;
}

// ---------------------------------------------------------------------------
// 2026-12-27 特殊规则批：三件传奇的随机生成部分。
// - Cane of Kulemak 掉落带 3 条隐匿词缀（Catarina 前缀 + 后缀 + 前缀或
//   后缀），揭露时三选一；本作生成时直接揭露（随机选定），数值按
//   「揭露词缀幅度」放大。Catarina 专属池不在导入数据内，前缀走通用
//   隐匿池（Chosen），已在清单注明。
// - Eyes of the Greatwolf 掉落带两条随机魔符附魔（原版附魔池，见
//   TALISMAN_ENCHANTS），可缩放数值按「附魔幅度」放大且不向上取整。
//   隐藏数值的 ActionSpeedReduction 附魔因数值未知不入池。
// - The Eternal Struggle 带一条焚界者 + 一条灭界者异能隐式，一侧
//   Grand/Exceptional（3-4 阶）、另一侧 Lesser/Greater（1-2 阶），
//   高阶一侧为支配方。项链异能隐式池不在导入数据内，只存阶数判定
//   支配，不虚构隐式数值，已在清单注明。
// ---------------------------------------------------------------------------
const TALISMAN_ENCHANTS = [
  ['area', '16% increased Area of Effect', {areaOfEffectPct: 16}],
  ['life', '15% increased maximum Life', {hpPct: 15}],
  ['pierce', 'Projectiles Pierce 3 additional Targets', {additionalPierce: 3}, 'flat'],
  ['lifeArmour', 'Gain 15% of Maximum Life as Extra Armour', {lifeAsExtraArmour: 15}],
  ['critMulti', '+40% to Global Critical Strike Multiplier', {critMulti: 40}],
  ['projSpeed', '30% increased Projectile Speed', {projectileSpeedPct: 30}],
  ['mana', '30% increased maximum Mana', {manaPct: 30}],
  ['moveSpeed', '12% increased Movement Speed', {movementSpeed: 12}],
  ['defences', '30% increased Global Defences',
    {armorPct: 30, evasionRatingPct: 30, energyShieldPct: 30}],
  ['ignoreArmour', 'Hits ignore Enemy Physical Damage Reduction',
    {ignorePhysicalReductionChance: 100}],
  ['firePen', 'Damage Penetrates 15% Fire Resistance', {firePenetration: 15}],
  ['wither', '35% increased Effect of Withered', {witherEffectPct: 35}],
  ['lightningPen', 'Damage Penetrates 15% Lightning Resistance',
    {lightningPenetration: 15}],
  ['coldPen', 'Damage Penetrates 15% Cold Resistance', {coldPenetration: 15}],
  ['maxFireRes', '+4% to maximum Fire Resistance', {maxFireResistance: 4}],
  ['maxColdRes', '+4% to maximum Cold Resistance', {maxColdResistance: 4}],
  ['maxLightningRes', '+4% to maximum Lightning Resistance',
    {maxLightningResistance: 4}],
  ['minCharges', '+1 to Minimum Endurance, Frenzy and Power Charges',
    {minEnduranceCharges: 1, minFrenzyCharges: 1, minPowerCharges: 1}, 'flat'],
  ['cooldown', '20% increased Cooldown Recovery Rate',
    {globalCooldownRecovery: 20}],
  ['igniteImmune', 'Unaffected by Ignite', {igniteImmune: 100}],
  ['exert', 'Warcries Exert 1 additional Attack', {extraExerts: 1}, 'flat'],
  ['markEffect', '30% increased Effect of your Marks', {markEffectPct: 30}],
  ['maxEndurance', '+1 to Maximum Endurance Charges',
    {maxEnduranceCharges: 1}, 'flat'],
  ['maxPower', '+1 to Maximum Power Charges', {maxPowerCharges: 1}, 'flat'],
  ['maxFrenzy', '+1 to Maximum Frenzy Charges', {maxFrenzyCharges: 1}, 'flat'],
  ['spectre', '+1 to maximum number of Spectres',
    {minionSpectreLimit: 1}, 'flat'],
  ['heraldLevel', '+2 to Level of all Herald Skill Gems',
    {allHeraldSkillGemLevel: 2}, 'flat'],
  ['utilityFlask', 'Utility Flasks gain 2 Charges every 3 seconds',
    {utilityFlaskChargesPerSecond: 200 / 3}],
  ['dotMulti', '+20% to Damage over Time Multiplier', {dotMultiplier: 20}],
  ['extraProj', 'Skills fire an additional Projectile',
    {additionalProjectiles: 1}, 'flat'],
  ['takenAsFire',
    '100% of Cold and Lightning Damage from Hits taken as Fire Damage',
    {coldTakenAsFire: 100, lightningTakenAsFire: 100}],
  ['minionDotMulti', 'Minions have +30% to Damage over Time Multiplier',
    {minionDotMultiplier: 30}],
  ['freezeAttacker',
    '20% chance to Freeze Enemies for 1 second when they Hit you',
    {freezeAttackerOnHitChance: 20}],
  ['gemQuality', '+15% to Quality of all Skill Gems',
    {allSkillGemQuality: 15}, 'flat'],
  ['attributes', '15% increased Attributes',
    {strengthPct: 15, dexterityPct: 15, intelligencePct: 15}],
  ['gemLevel', '+1 to Level of all Skill Gems',
    {allSkillGemLevel: 1}, 'flat'],
].map(([id, text, stats, flat]) => ({id, text, stats, flat: Boolean(flat)}));
const talismanEnchantById = new Map(TALISMAN_ENCHANTS.map(e => [e.id, e]));
export {TALISMAN_ENCHANTS};

// Perfidy (3.19) spawns with two of these three banner buff mods.
export const PERFIDY_BANNER_MODS = Object.freeze([
  {id:'war', min:100, max:200,
    text:value => `战争旗帜的肾上腺素持续时间提高 ${value}%`,
    stat:'warBannerAdrenalineDurationPct', scale:.01},
  {id:'dread', min:2, max:4,
    text:value => `恐惧旗帜插下时额外 +${value} 护体层数上限`,
    stat:'dreadBannerFortifyMaxBonus', scale:1},
  {id:'defiance', min:100, max:200,
    text:value => `抗争旗帜的嘲讽持续时间提高 ${value}%`,
    stat:'defianceBannerTauntDurationPct', scale:.01},
]);
const perfidyModById = new Map(PERFIDY_BANNER_MODS.map(mod => [mod.id, mod]));

function rollSpecialUnique(item, def, rngInput) {
  const rng = () => Math.min(.999999, Math.max(0, rngInput()));
  delete item.unveiledMods;
  delete item.talismanEnchants;
  delete item.eternalStruggle;
  delete item.perfidyBannerMods;
  if (def.english === 'Cane of Kulemak') {
    const used = new Set();
    const sides = ['prefixes', 'suffixes', rng() < .5 ? 'prefixes' : 'suffixes'];
    item.unveiledMods = sides.map(side => {
      const pool = pobSpecialModsForItem(item, 'veiled', side, used)
        .filter(mod => !used.has(mod.group));
      const chosen = pool[Math.min(pool.length - 1,
        Math.floor(rng() * pool.length))];
      used.add(chosen.group);
      return {...makePobMod(item, chosen.id, rng), unveiled: true};
    });
  } else if (def.english === 'Eyes of the Greatwolf') {
    const pool = [...TALISMAN_ENCHANTS];
    item.talismanEnchants = [0, 1].map(() =>
      pool.splice(Math.min(pool.length - 1,
        Math.floor(rng() * pool.length)), 1)[0].id);
  } else if (def.english === 'Perfidy') {
    const pool = [...PERFIDY_BANNER_MODS];
    item.perfidyBannerMods = [0, 1].map(() => {
      const mod = pool.splice(Math.min(pool.length - 1,
        Math.floor(rng() * pool.length)), 1)[0];
      return {id:mod.id,
        value:mod.min + Math.floor(rng() * (mod.max - mod.min + 1))};
    });
  } else if (def.english === 'The Eternal Struggle') {
    const high = 3 + Math.floor(rng() * 2); // Grand / Exceptional
    const low = 1 + Math.floor(rng() * 2); // Lesser / Greater
    item.eternalStruggle = rng() < .5
      ? {emberRank: high, ichorRank: low}
      : {emberRank: low, ichorRank: high};
  }
}

// Items created before the special-rules batch lack these fields;
// migrate deterministically from the item identity instead of rejecting
// the save.
function ensureSpecialUnique(item, def) {
  const missing = (def.english === 'Cane of Kulemak' && !item.unveiledMods)
    || (def.english === 'Eyes of the Greatwolf' && !item.talismanEnchants)
    || (def.english === 'The Eternal Struggle' && !item.eternalStruggle)
    || (def.english === 'Perfidy' && !item.perfidyBannerMods);
  if (!missing) return;
  let seed = 2166136261;
  for (const ch of String(item.id || def.id))
    seed = Math.imul(seed ^ ch.codePointAt(0), 16777619);
  const rng = () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822519);
    seed ^= seed >>> 13;
    return (seed >>> 0) / 4294967296;
  };
  rollSpecialUnique(item, def, rng);
}

function validateSpecialUnique(item, def) {
  ensureSpecialUnique(item, def);
  if (def.english === 'Cane of Kulemak') {
    if (!Array.isArray(item.unveiledMods) || item.unveiledMods.length !== 3)
      throw Error('Cane of Kulemak 揭露词缀数量无效。');
    for (const mod of item.unveiledMods) {
      const modDef = pobMod(mod?.id);
      if (!modDef || modDef.source !== 'veiled' || mod.unveiled !== true)
        throw Error('Cane of Kulemak 揭露词缀来源无效。');
    }
  } else if (item.unveiledMods !== undefined) {
    throw Error('揭露词缀只属于 Cane of Kulemak。');
  }
  if (def.english === 'Eyes of the Greatwolf') {
    if (!Array.isArray(item.talismanEnchants)
        || item.talismanEnchants.length !== 2
        || new Set(item.talismanEnchants).size !== 2
        || item.talismanEnchants.some(id => !talismanEnchantById.has(id)))
      throw Error('Eyes of the Greatwolf 附魔无效。');
  } else if (item.talismanEnchants !== undefined) {
    throw Error('魔符附魔只属于 Eyes of the Greatwolf。');
  }
  if (def.english === 'The Eternal Struggle') {
    const ranks = item.eternalStruggle;
    const valid = ranks && [ranks.emberRank, ranks.ichorRank]
      .every(rank => Number.isInteger(rank) && rank >= 1 && rank <= 4)
      && Math.max(ranks.emberRank, ranks.ichorRank) >= 3
      && Math.min(ranks.emberRank, ranks.ichorRank) <= 2;
    if (!valid) throw Error('The Eternal Struggle 异能阶数无效。');
  } else if (item.eternalStruggle !== undefined) {
    throw Error('异能阶数只属于 The Eternal Struggle。');
  }
  if (def.english === 'Perfidy') {
    const mods = item.perfidyBannerMods;
    if (!Array.isArray(mods) || mods.length !== 2
        || new Set(mods.map(mod => mod?.id)).size !== 2
        || mods.some(mod => {
          const def2 = perfidyModById.get(mod?.id);
          return !def2 || !Number.isInteger(mod.value)
            || mod.value < def2.min || mod.value > def2.max;
        }))
      throw Error('Perfidy 随机旗帜增益词缀无效。');
  } else if (item.perfidyBannerMods !== undefined) {
    throw Error('随机旗帜增益词缀只属于 Perfidy。');
  }
}

// Magnitude line value (rolled percent) for the special uniques.
function specialMagnitude(item, def, pattern) {
  const index = def.lines.findIndex(line => pattern.test(line.text));
  return index < 0 ? 0 : (item.uniqueValues[index]?.[0] || 0) / 100;
}

function applySpecialUniqueStats(item, def, result) {
  if (def.english === 'Cane of Kulemak' && item.unveiledMods) {
    const scale = 1 + (result.global.unveiledMagnitudePct
      ?? specialMagnitude(item, def,
        /increased Unveiled Modifier magnitudes/));
    for (const mod of item.unveiledMods) {
      const effects = pobModStats(mod);
      for (const scope of ['local', 'global'])
        for (const [key, value] of Object.entries(effects[scope]))
          result[scope][key] = round((result[scope][key] ?? 0)
            + value * scale);
    }
  }
  if (def.english === 'Eyes of the Greatwolf' && item.talismanEnchants) {
    const magnitude = result.global.enchantmentMagnitudePct
      ?? specialMagnitude(item, def,
        /increased Enchantment Modifier magnitudes/);
    for (const id of item.talismanEnchants) {
      const enchant = talismanEnchantById.get(id);
      if (!enchant) continue;
      for (const [key, base] of Object.entries(enchant.stats)) {
        // Scalable values multiply and truncate (never round up);
        // flat counts (charges, projectiles, gem levels) truncate too,
        // so +1 gem level needs exactly 100% magnitude.
        const scaled = Math.floor(base * (1 + magnitude) + 1e-9);
        const value = enchant.flat ? scaled : scaled / 100;
        if (value) result.global[key] =
          round((result.global[key] ?? 0) + value);
      }
    }
  }
  if (def.english === 'Perfidy' && item.perfidyBannerMods) {
    for (const rolled of item.perfidyBannerMods) {
      const mod = perfidyModById.get(rolled.id);
      if (mod) result.global[mod.stat] =
        round((result.global[mod.stat] ?? 0) + rolled.value * mod.scale);
    }
  }
  if (def.english === 'The Eternal Struggle' && item.eternalStruggle) {
    const {emberRank, ichorRank} = item.eternalStruggle;
    if (emberRank > ichorRank) result.global.dominantSearingExarch = 1;
    if (ichorRank > emberRank) result.global.dominantEaterOfWorlds = 1;
  }
}

function rollLine(line, rng) {
  return line.ranges.map(({min, max, step}) => {
    const count = Math.round((max - min) / step);
    const roll = rng();
    if (!Number.isFinite(roll) || roll < 0 || roll > 1) throw Error('传奇随机值无效。');
    return round(min + Math.min(count, Math.floor(roll * (count + 1))) * step);
  });
}

function checkBase(item, def) {
  if (!def || item.baseId !== def.baseId || item.baseName !== baseDefinition(item)?.name ||
      slotFor(item.slot) !== def.slot || item.weaponType !== def.weaponType) throw Error('传奇装备与基底不匹配。');
  if (!Number.isInteger(item.level) || item.level < def.dropLevel || item.level > 100) throw Error('传奇装备等级无效。');
}

// Base rolls remain intact for validateBase. Unique lines replace the base implicits in combat and tooltips.
export function applyPobUnique(item, definitionOrId, rng = middle) {
  const def = byId.get(typeof definitionOrId === 'string' ? definitionOrId : definitionOrId?.id);
  checkBase(item, def);
  const uniqueValues = def.lines.map(line => rollLine(line, rng));
  delete item.huntId;
  delete item.uniqueTemplate;
  Object.assign(item, {
    rarity:'unique', name:`${uniqueDisplayName(def)} · ${item.baseName}`, uniqueId:def.id, uniqueValues,
    prefixes:[], suffixes:[],
  });
  rollSpecialUnique(item, def, rng);
  if (def.flags.includes('Corrupted')) item.corrupted = true;
  if (def.flags.includes('Mirrored')) item.mirrored = true;
  syncUniqueSockets(item);
  return item;
}

export function validatePobUnique(item) {
  const def = pobUniqueDefinition(item);
  checkBase(item, def);
  if (item.rarity !== 'unique' || ![`${def.name} · ${item.baseName}`, `${uniqueDisplayName(def)} · ${item.baseName}`].includes(item.name) ||
      item.huntId !== undefined || item.uniqueTemplate !== undefined ||
      !Array.isArray(item.prefixes) || item.prefixes.length || !Array.isArray(item.suffixes) || item.suffixes.length ||
      def.flags.includes('Corrupted') && !item.corrupted || def.flags.includes('Mirrored') && !item.mirrored) {
    throw Error('传奇装备标记或词缀无效。');
  }
  validateSpecialUnique(item, def);
  if (!Array.isArray(item.uniqueValues) || item.uniqueValues.length !== def.lines.length) throw Error('传奇词缀数量无效。');
  for (const [index, line] of def.lines.entries()) {
    const values = item.uniqueValues[index];
    if (!Array.isArray(values) || values.length !== line.ranges.length) throw Error('传奇词缀掷值数量无效。');
    for (const [i, {min,max,step}] of line.ranges.entries()) {
      const value = values[i];
      if (!Number.isFinite(value) || value < min || value > max ||
          round(min + Math.round((value - min) / step) * step) !== value) throw Error('传奇词缀掷值超出原作范围。');
    }
  }
  return true;
}

export function rerollPobUnique(item, rng = middle, implicit = false) {
  validatePobUnique(item);
  item.uniqueValues = pobUniqueDefinition(item).lines.map((line, i) =>
    line.implicit === implicit ? rollLine(line, rng) : item.uniqueValues[i]);
  if (!implicit && pobUniqueDefinition(item).english === 'Perfidy')
    rollSpecialUnique(item, pobUniqueDefinition(item), rng);
  return item;
}

function numbersFor(line, values) {
  return line.numbers.map(number => number.value ?? number.factor * values[number.index]);
}

// Corruption can replace implicits. Keep the original indices for the saved explicit rolls.
function replacedImplicit(item, line) {
  return line.implicit && item.corruptionMods?.length > 0;
}

function recentActive(s, line) {
  const age = s.elapsed - s.recent?.[line.recent];
  return age >= 0 && age < line.seconds;
}

function hasInfluence(item, influence) {
  const def = pobUniqueDefinition(item);
  // Venarius' Astrolabe carries Elder, Shaper and every Conqueror
  // influence as a line rather than definition flags.
  const allInfluences = def?.lines.some(line =>
    line.text === 'Has Elder, Shaper and all Conqueror Influences');
  // The Eternal Struggle is both a Searing Exarch and an Eater of
  // Worlds item (its two eldritch implicits), whichever is dominant.
  const eternal = (['searingExarch', 'exarch'].includes(influence)
      && def?.lines.some(line => line.text === 'Searing Exarch Item'))
    || (['eaterOfWorlds', 'eater'].includes(influence)
      && def?.lines.some(line => line.text === 'Eater of Worlds Item'));
  return item?.influences?.includes(influence) || allInfluences || eternal ||
    def?.flags.includes(
      `${influence[0].toUpperCase()}${influence.slice(1)} Item`);
}

// B13a handedness lines, read straight off the unique definition so
// condition evaluation does not recurse into pobUniqueStats.
const hasUniqueLineText = (item, text) =>
  Boolean(pobUniqueDefinition(item)?.lines.some(line => line.text === text));
const ONE_HANDED_MELEE_TYPES = ['claw', 'dagger', 'sword', 'axe', 'mace',
  'sceptre'];
function weaponCountsAsType(weapon, type) {
  if (!weapon) return false;
  if (weapon.weaponType === type) return true;
  // Varunastra counts as all one handed melee weapon types.
  return ONE_HANDED_MELEE_TYPES.includes(type) &&
    hasUniqueLineText(weapon, 'Counts as all One Handed Melee Weapon Types');
}
function countsAsDualWielding(equipment) {
  return Boolean(equipment.weapon?.weaponType &&
    (equipment.offhand?.weaponType ||
      hasUniqueLineText(equipment.weapon, 'Counts as Dual Wielding')));
}

// Empty sockets are exactly the sockets holding no gem instance, on
// every item; no socketSlot/main-group special case.
function emptySockets(s, item) {
  if (!item.sockets) return [];
  validateSockets(item);
  return item.sockets.colors.filter((_,index)=>item.sockets.gemIds[index]===null);
}

function effectCount(line, item, s, isAttack) {
  if (line.attackOnly && !isAttack) return 0;
  const tags = SKILLS.find(skill => skill.id === s?.skillId)?.tags;
  if (line.meleeOnly && !tags?.includes('近战')) return 0;
  if (line.spellOnly) {
    if (!tags?.includes('法术') || tags.includes('召唤')) return 0;
  }
  if (line.recent && (!s || recentActive(s, line) === Boolean(line.negateRecent))) return 0;
  if (!line.condition) return 1;
  if (!s) return 0;
  if (line.charge) {
    const count = s.charges?.enabled ? s.charges.stacks[line.charge].length : 0;
    if (line.condition === 'perCharge') return count;
    if (line.condition === 'noCharges') return Number(count === 0);
    if (line.condition === 'hasCharge') return Number(count > 0);
    return Number(count > 0 && count === s.charges.cap[line.charge]);
  }
  const equipment = s.equipment ?? {};
  switch (line.condition) {
    case 'enemyBleeding': return Number(s.enemy?.ailments?.some(ailment =>
      ailment.kind === 'bleed' && ailment.remaining > 0));
    case 'enemyIgnited': return Number(s.enemy?.ailments?.some(ailment =>
      ailment.kind === 'ignite' && ailment.remaining > 0));
    case 'level': return Math.floor((s.level ?? 0) / (line.perLevels ?? 1));
    case 'main': return Number(item === equipment.weapon);
    case 'off': return Number(item === equipment.offhand);
    case 'attack': return Number(!!isAttack);
    case 'offAttack': return Number(!!isAttack && item === equipment.offhand);
    case 'dual': return Number(countsAsDualWielding(equipment));
    case 'shield': return Number(baseDefinition(equipment.offhand)?.type === 'Shield');
    case 'emptyOffhand': return Number(!equipment.offhand);
    case 'recentWarcry': return Number(recentWarcryCount(s) > 0);
    case 'magicLeftRing': return Number(equipment.ring1?.rarity === 'magic');
    case 'leftRing': return Number(item === equipment.ring1);
    case 'rightRing': return Number(item === equipment.ring2);
    case 'oppositeRing': {
      const opposite = item === equipment.ring1 ? equipment.ring2 : item === equipment.ring2 ? equipment.ring1 : null;
      return Number(!!hasInfluence(opposite, line.influence));
    }
    case 'influenceCount': return Object.values(equipment).filter(gear => hasInfluence(gear, line.influence)).length;
    case 'weaponType': return Number([equipment.weapon, equipment.offhand].some(weapon => weaponCountsAsType(weapon, line.weaponType)));
    case 'minionFamily': {
      const family = SKILLS.find(skill => skill.id === s.skillId)?.effects?.minion?.family;
      return Number(line.minionFamilies?.includes(family));
    }
    case 'weaponAttack': return isAttack ? [equipment.weapon, equipment.offhand].filter(gear => weaponCountsAsType(gear, line.weaponType)).length /
      (equipment.offhand?.weaponType ? 2 : 1) : 0;
    case 'socketColor': return item.sockets?.colors.filter(color => color === line.color).length ?? 0;
    case 'emptySockets': return emptySockets(s, item).length;
    case 'emptyColor': return Object.values(equipment).filter(gear => gear?.sockets)
      .reduce((sum, gear) => sum + emptySockets(s, gear).filter(color => color === line.color).length, 0);
    case 'socketedGems': return (item.sockets?.colors.length ?? 0) - emptySockets(s, item).length;
    case 'mapMods': return s.activeMap?.item.mods.length ?? 0;
    case 'allCorrupted': return Number(Object.values(equipment).every(gear => !gear || gear.corrupted));
    case 'noneCorrupted': return Number(!Object.values(equipment).some(gear => gear?.corrupted));
    case 'bowAttack': return Number(isAttack && equipment.weapon?.weaponType === 'bow');
    case 'spell': {
      const tags = SKILLS.find(skill => skill.id === s.skillId)?.tags;
      return Number(!!tags?.includes('法术') && !tags.includes('召唤'));
    }
    case 'uniqueCount': return Object.values(equipment).filter(gear => gear?.rarity === 'unique').length;
    case 'hasNormal': return Number(Object.values(equipment).some(gear => gear?.rarity === 'normal'));
    case 'corruptedCount': return Object.values(equipment).filter(gear => gear?.corrupted).length;
    case 'uncorruptedCount': return Object.values(equipment).filter(gear => gear && !gear.corrupted).length;
    default: return 0;
  }
}


// Rolled text of an unmapped line, joining split fragments whose second
// half carries the condition ("Gain ... if you've" + "used a Sapphire
// Flask Recently"). Yields [text, linesConsumed].
const JOIN_NEXT_LINE = /^(used an? (?:Sapphire|Ruby|Topaz|Amethyst) Flask Recently|your Skills have dealt a Critical Strike Recently|Fire, Cold, or Lightning Resistance, up to a maximum of [\d.]+%|Physical Damage per [\d.]+ Strength|your maximum number of Power Charges|of your Traps are Triggered by an Enemy)$/;
function rolledUniqueText(item, line, index) {
  let text = line.text;
  const rolled = item.uniqueValues?.[index] || [];
  line.ranges.forEach((r, j) => {
    text = text.replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/,
      String(rolled[j] ?? (r.min + r.max) / 2));
  });
  return text;
}
function unmappedUniqueText(item, def, index) {
  const line = def.lines[index];
  let text = rolledUniqueText(item, line, index);
  const next = def.lines[index + 1];
  if (next && !next.mapped && JOIN_NEXT_LINE.test(next.text)) {
    text += ' ' + rolledUniqueText(item, next, index + 1);
    return [text, 2];
  }
  return [text, 1];
}

const lifeModifierCache = new WeakMap();
function hasLifeModifier(item) {
  if (!item) return false;
  const sig = [...(item.prefixes || []), ...(item.suffixes || [])]
    .map(mod => mod.id).join(',') + '|' + (item.uniqueId || '');
  const cached = lifeModifierCache.get(item);
  if (cached?.sig === sig) return cached.value;
  const value = hasLifeModifierUncached(item);
  lifeModifierCache.set(item, {sig, value});
  return value;
}
function hasLifeModifierUncached(item) {
  if ((item.implicits || []).some(mod => ['maxHp', 'hpPct'].includes(mod.stat))) return true;
  for (const mod of [...(item.prefixes || []), ...(item.suffixes || [])]) {
    const effects = pobModStats(mod);
    if (effects.global.maxHp || effects.global.hpPct ||
        effects.local.maxHp || effects.local.hpPct) return true;
  }
  const def = pobUniqueDefinition(item);
  return !!def?.lines.some(line => line.mapped &&
    line.keys?.some(key => key === 'maxHp' || key === 'hpPct'));
}

// Live-state context for conditional unique lines (see unique-effects.mjs).
// phase 'state' reads the game state; phase 'final' also reads the resolved
// panel (result) for life/mana/reservation/attribute/resistance scaling.
export function uniqueConditionContext(s, item, isAttack, phase = 'state', result = null) {
  const equipment = s?.equipment ?? {};
  const e = s?.enemy;
  const alive = !!e && e.hp > 0;
  const ailment = kind => alive && (e.ailments || []).some(a =>
    a.kind === kind && a.remaining > 0 && a.rate > 0);
  const curseCount = alive
    ? Object.values(e.curseGems || {}).filter(entry => entry.until > s.elapsed).length : 0;
  const enemy = {
    present: alive,
    bleeding: ailment('bleed'), ignited: ailment('ignite'),
    burning: ailment('ignite') || ailment('burn'),
    poisoned: ailment('poison'),
    chilled: alive && e.chillTime > 0, frozen: alive && e.frozen > 0,
    shocked: alive && e.shockTime > 0,
    blinded: alive && e.blindUntil > s.elapsed,
    taunted: alive && e.tauntUntil > s.elapsed,
    hindered: alive && e.hinderedUntil > s.elapsed,
    maimed: alive && e.maimUntil > s.elapsed,
    cursed: curseCount > 0, curseCount,
    curseExpiredFraction: alive ? Math.max(0, ...Object.values(e.curseGems || {})
      .filter(entry => entry.until > s.elapsed && entry.duration > 0)
      .map(entry => (s.elapsed - (entry.appliedAt ?? entry.until - entry.duration)) / entry.duration)) : 0,
    fullLife: alive && e.hp >= e.maxHp, lowLife: alive && e.hp <= e.maxHp * .5,
    rarity: alive ? e.rarity : null,
    witherStacks: alive && e.playerWither?.remaining > 0 ? e.playerWither.stacks : 0,
    poisonStacks: alive ? (e.ailments || []).filter(a => a.kind === 'poison' && a.remaining > 0).length : 0,
  };
  enemy.ailmentTypes = [enemy.bleeding, enemy.ignited, enemy.poisoned, enemy.chilled,
    enemy.frozen, enemy.shocked, alive && e.scorchUntil > s.elapsed,
    alive && e.brittleUntil > s.elapsed, alive && e.sappedUntil > s.elapsed]
    .filter(Boolean).length;
  const units = (s?.allies?.units || []).filter(unit => unit?.hp > 0);
  const family = (...names) => units.filter(unit =>
    names.includes(unit.family) || names.includes(unit.kind)).length;
  const deployments = kind => (s?.deployments?.instances || [])
    .filter(d => d.kind === kind && d.status === 'active')
    .reduce((n, d) => n + d.count, 0);
  const allies = {
    count: units.length,
    minions: units.filter(unit => unit.kind !== 'totem').length,
    zombies: family('raise-zombie', 'summon-zombie'),
    skeletons: units.filter(unit => unit.family === 'summon-skeletons' ||
      String(unit.kind || '').startsWith('skeleton')).length,
    spectres: family('raise-spectre', 'spectre'),
    ragingSpirits: family('summon-raging-spirit'),
    golems: family('golem'),
    totems: family('totem') + deployments('totem'),
    brands: deployments('brand'),
    corpses: s?.allies?.corpses || 0,
  };
  const equipped = Object.values(equipment).filter(Boolean);
  const others = equipped.filter(gear => gear !== item);
  const influenceNames = ['shaper', 'elder', 'crusader', 'redeemer', 'hunter', 'warlord'];
  const gear = {
    weaponType: equipment.weapon?.weaponType || null,
    itemSlot: item === equipment.weapon ? 'main' : item === equipment.offhand ? 'off'
      : item === equipment.ring1 ? 'ring1' : item === equipment.ring2 ? 'ring2' : item?.slot,
    unarmed: !equipment.weapon,
    dualWielding: countsAsDualWielding(equipment),
    emptyOffhand: !equipment.offhand,
    shield: baseDefinition(equipment.offhand)?.type === 'Shield',
    chest: !!equipment.body,
    magicRing: [equipment.ring1, equipment.ring2].some(ring => ring?.rarity === 'magic'),
    magicItem: equipped.some(gearItem => gearItem.rarity === 'magic'),
    uniqueCount: equipped.filter(gearItem => gearItem.rarity === 'unique').length,
    corruptedCount: equipped.filter(gearItem => gearItem.corrupted).length,
    allCorrupted: equipped.length > 0 && equipped.every(gearItem => gearItem.corrupted),
    allShaper: equipped.length > 0 && equipped.every(gearItem => hasInfluence(gearItem, 'shaper')),
    allElder: equipped.length > 0 && equipped.every(gearItem => hasInfluence(gearItem, 'elder')),
    influenceTypes: influenceNames.filter(name =>
      others.some(gearItem => hasInfluence(gearItem, name))).length,
    lifeModifiersOnOtherItems: item ? others.some(hasLifeModifier) : false,
    whiteSockets: item?.sockets?.colors.filter(color => color === 'white').length ?? 0,
    selfCursedVulnerability: equipped.some(gearItem =>
      pobUniqueDefinition(gearItem)?.lines.some(line =>
        line.text === 'You are Cursed with Vulnerability')),
  };
  const chargesEnabled = !!s?.charges?.enabled;
  const charges = {
    power: chargesEnabled ? s.charges.stacks.power.length : 0,
    frenzy: chargesEnabled ? s.charges.stacks.frenzy.length : 0,
    endurance: chargesEnabled ? s.charges.stacks.endurance.length : 0,
    cap: chargesEnabled ? s.charges.cap : {power: 0, frenzy: 0, endurance: 0},
  };
  const playerAilments = s?.playerAilments || {};
  const ctx = {
    phase, isAttack: !!isAttack,
    skillTags: SKILLS.find(skill => skill.id === s?.skillId)?.tags || [],
    enemy, allies, gear, charges,
    player: {
      ailments: {
        ignite: playerAilments.ignite > 0, chill: playerAilments.chill > 0,
        shock: playerAilments.shock > 0, freeze: playerAilments.freeze > 0,
        bleed: (playerAilments.bleeds || []).some(b => b.remaining > 0),
      },
      rage: s?.rage?.value || 0, rageMax: 30,
      fortifyStacks: s?.fortifyTimer > 0 ? s.fortifyStacks || 0 : 0,
      stance: s?.stance || 'blood',
      flaskActive: (s?.flasks || []).some(slot => slot?.activeUntil > (s?.elapsed || 0)),
      energyShield: s?.barrier || 0,
      physicalAegisUp: false,
      exertingWarcries: exertingWarcryCount(s),
    },
    recent: (key, seconds = 4) => {
      if (key === 'warcry') return recentWarcryCount(s, seconds) > 0;
      const age = (s?.elapsed ?? 0) - s?.recent?.[key];
      return age >= 0 && age < seconds;
    },
    recentCount: key => {
      const list = key === 'kill' ? s?.recentKills
        : key === 'shockedKill' ? s?.recentShockedKills
        : key === 'shockNonShocked' ? s?.recentShockNonShocked : null;
      return (list || []).filter(at => (s?.elapsed ?? 0) - at < 4).length;
    },
    final: null,
  };
  if (phase === 'final' && result) {
    const uncappedResistance = {
      fire: (result.resistance || 0) + (result.fireLightningRes || 0) + (result.fireResistance || 0),
      cold: (result.resistance || 0) + (result.coldResistance || 0),
      lightning: (result.resistance || 0) + (result.fireLightningRes || 0) + (result.lightningResistance || 0),
      chaos: (result.chaosResistance || 0) + (result.resistance || 0) * .5 +
        (result.intelligence || 0) * .001,
    };
    ctx.final = {
      strength: result.strength || 0, dexterity: result.dexterity || 0,
      intelligence: result.intelligence || 0,
      omniscience: (result.strength || 0) + (result.dexterity || 0) + (result.intelligence || 0),
      lowLife: !result.chaosImmune && s.playerHp <= result.fullLife * .5,
      fullLife: s.playerHp >= result.maxHp,
      lowMana: result.manaCap > 0 && s.mana <= result.manaCap * .5,
      fullMana: result.manaCap > 0 && s.mana >= result.manaCap,
      lifeReservedPct: result.lifeReservedPct || 0,
      reservedLife: (result.fullLife || 0) * (result.lifeReservedPct || 0),
      reservedMana: Math.max(0, (result.maxMana || 0) - (result.manaCap || 0)),
      heraldCount: result.heraldCount || 0,
      uncappedResistance,
      lightningResistance: Math.min(uncappedResistance.lightning,
        (result.resistCap ?? .75) + (result.maxLightningResistance || 0)),
      barrierMax: result.barrierMax || 0,
      lifeRegenPerSecond: (result.regen || 0) +
        (result.fullLife || 0) * (result.lifeRegenPct || 0),
    };
  }
  return ctx;
}

// Cache-invalidation signature for conditional unique stats: every state
// input the evaluator reads, so needsRefresh recomputes when a gate flips.
export function uniqueConditionSignature(s, stats) {
  const ctx = uniqueConditionContext(s, null, true, 'final', stats);
  const recentKeys = ['kill', 'block', 'hitEnemy', 'savageHit', 'vaalSkill',
    'consumeCorpse', 'stanceChange', 'fireSkill', 'crit', 'hitTaken',
    'flask_sapphire', 'flask_ruby', 'flask_topaz', 'flask_amethyst'];
  return JSON.stringify([
    Object.values(ctx.enemy), Object.values(ctx.allies),
    ctx.player.ailments, ctx.player.rage, ctx.player.fortifyStacks,
    ctx.player.stance, ctx.player.flaskActive, ctx.player.energyShield > 0,
    ctx.player.exertingWarcries, ctx.charges,
    recentKeys.map(key => ctx.recent(key) ? 1 : 0).join(''),
    ctx.recentCount('kill'), ctx.recentCount('shockedKill'),
    ctx.recentCount('shockNonShocked'),
    ctx.final && [ctx.final.lowLife, ctx.final.fullLife, ctx.final.lowMana,
      ctx.final.fullMana, ctx.final.lifeReservedPct,
      Math.floor(ctx.final.reservedMana / 50), Math.floor(ctx.final.reservedLife / 100),
      ctx.final.heraldCount, ctx.final.strength, ctx.final.dexterity,
      ctx.final.intelligence,
      ...Object.values(ctx.final.uncappedResistance).map(v => Math.floor(v * 100))],
    Object.values(s?.equipment ?? {}).map(gearItem => gearItem
      ? [gearItem.uniqueId || gearItem.baseId, gearItem.rarity,
         gearItem.corrupted ? 1 : 0, (gearItem.influences || []).join('+'),
         gearItem.sockets?.colors.join('') || ''].join(':') : '').join('|'),
  ]);
}

export function pobUniqueStats(item, s, isAttack) {
  const result = {local:{}, global:{}};
  const def = pobUniqueDefinition(item);
  if (!def) return result;
  if (item.sockets !== undefined) validateSockets(item);
  const conditionCtx = uniqueConditionContext(s, item, isAttack);
  for (let i = 0; i < def.lines.length; i++) {
    const sourceLine = def.lines[i];
    // PoB 3.19 overrides the weapon's PhysicalMin/Max/DPS to zero.
    // A local -100% increased modifier would add with quality instead.
    if (def.slot === 'weapon' && sourceLine.text === 'No Physical Damage') {
      result.local.noPhysicalDamage = 1;
      continue;
    }
    const line = runtimeLine(sourceLine);
    if (!line.mapped) {
      // Lines the generator did not map: exact-effect mapping by text,
      // with rolled range values substituted. Conditional lines evaluate
      // against live state (true zero while the condition is false);
      // final-phase lines defer to applyUniqueLifeConditions.
      // Cut/flavour lines do nothing.
      const [text, consumed] = unmappedUniqueText(item, def, i);
      i += consumed - 1;
      let extra = conditionalUniqueLineStats(text, conditionCtx);
      if (extra?.deferred) extra = null;
      else if (!extra) {
        extra = uniqueLineStats(text) || ascLineStats(text);
        if (extra && /during any Flask Effect/i.test(text)) {
          const flaskActive = (s?.flasks || []).some(slot => slot.activeUntil > (s?.elapsed || 0));
          if (!flaskActive) extra = null;
        }
      }
      if (extra && !extra.cut && !extra.flavour) {
        for (const [k, v] of Object.entries(extra)) {
          if (typeof v === 'number' && !['restriction','flavour','cut'].includes(k)) { mergeStatValue(result.global, k, v); result.global[k] = round(result.global[k]); }
        }
      }
      continue;
    }
    if (line.socketRule || line.attribute || line.life || line.blockOverride || replacedImplicit(item, line)) continue;
    if (line.charge && s?.charges?.enabled) result.global.usesChargeScaling = 1;
    const count = effectCount(line, item, s, isAttack);
    if (!count) continue;
    const stats = line.local ? result.local : result.global;
    const values = numbersFor(line, item.uniqueValues[i]);
    for (const [j, key] of line.keys.entries()) {
      const value = values[line.paired ? j % 2 : j] ?? values[0];
      mergeStatValue(stats, key, value * line.scale * count); stats[key] = round(stats[key]);
    }
  }
  // Special generation (unveiled mods / talisman enchants / eldritch
  // dominance) reads the rolled magnitude lines settled above.
  applySpecialUniqueStats(item, def, result);
  return result;
}

export function pobOnslaughtSources(s) {
  const sources = {permanent:false,effect:0,evasion:0,chillAvoidance:0,procs:[]};
  for (const item of Object.values(s?.equipment ?? {})) {
    const def = pobUniqueDefinition(item);
    if (!def) continue;
    for (const [index,line] of def.lines.entries()) {
      if (replacedImplicit(item,line)) continue;
      if (line.keys?.includes('onslaughtPermanent')) sources.permanent = true;
      if (line.keys?.includes('onslaughtEffectPct')) sources.effect += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.keys?.includes('onslaughtEvasionPct')) sources.evasion += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.keys?.includes('onslaughtChillAvoidance')) sources.chillAvoidance += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.onslaughtEvent) sources.procs.push({event:line.onslaughtEvent,duration:line.onslaughtDuration,perEndurance:line.onslaughtPerEndurance,chance:line.onslaughtChance??1});
    }
  }
  return sources;
}

export function hasConditionalOnslaught(s, condition) {
  for (const item of Object.values(s?.equipment ?? {})) {
    const def = pobUniqueDefinition(item);
    if (def?.lines.some(line => line.onslaughtCondition === condition && !replacedImplicit(item,line))) return true;
  }
  return false;
}

// Attribute-derived damage must enter the base packets. Armour, evasion and
// accuracy need their final multipliers before their own modifiers can resolve.
export function applyUniqueAttributes(result, s, shieldDefences) {
  for (const item of Object.values(s.equipment)) {
    const def = pobUniqueDefinition(item);
    if (!def?.recent || result.minionShield && item === s.equipment.offhand) continue;
    for (const index of def.recent) {
      const line = def.lines[index];
      if (replacedImplicit(item, line)) continue;
      const checks = result.recentChecks ??= [];
      if (!checks.some(check => check.key === line.recent && check.seconds === line.seconds)) {
        checks.push({key:line.recent, seconds:line.seconds, active:recentActive(s, line)});
      }
    }
  }
  applyScaling(result, s, 'attributes', shieldDefences);
}

export function applyUniqueLifeConditions(result, s) {
  applyScaling(result, s, 'lifeConditions');
  // Final-phase conditional text lines: life/mana/reservation gates and
  // attribute/resistance scaling, evaluated against the resolved panel.
  const isAttack = SKILLS.find(skill => skill.id === s.skillId)?.tags.includes('攻击');
  for (const item of Object.values(s.equipment)) {
    const def = pobUniqueDefinition(item);
    if (!def || result.minionShield && item === s.equipment.offhand) continue;
    const ctx = uniqueConditionContext(s, item, isAttack, 'final', result);
    for (let i = 0; i < def.lines.length; i++) {
      if (runtimeLine(def.lines[i]).mapped || replacedImplicit(item, def.lines[i])) continue;
      const [text, consumed] = unmappedUniqueText(item, def, i);
      i += consumed - 1;
      const extra = conditionalUniqueLineStats(text, ctx);
      if (!extra || extra.deferred) continue;
      for (const [key, value] of Object.entries(extra)) {
        if (typeof value !== 'number') continue;
        if (key === 'armorPct') {
          // Armour already received its increased modifier; fold this
          // source into the same sum (same treatment as Onslaught armour).
          result.armor *= (1 + (result.armorPct || 0) + value) / (1 + (result.armorPct || 0));
          result.armorPct = (result.armorPct || 0) + value;
        } else if (key === 'lessDamageTaken') {
          result[key] = 1 - (1 - (result[key] || 0)) * (1 - value);
        } else {
          mergeStatValue(result, key, value);
        }
      }
    }
  }
}

export function applyUniqueDefences(result, s) {
  applyScaling(result, s, 'defences');
}

function scalingAmount(line, result, shield) {
  if (line.life) return 1;
  if (line.shield) return line.attribute === 'block' ? round((shield?.block || 0) * 100) : shield?.[line.attribute];
  if (line.compareTo) return Number(result[line.attribute] > result[line.compareTo]);
  switch (line.attribute) {
    case 'lowestDefence': return Math.min(result.armor, result.evasionRating);
    case 'totalAttributes': return result.strength + result.dexterity + result.intelligence;
    case 'lowestAttribute': return Math.min(result.strength, result.dexterity, result.intelligence);
    case 'lowestLifeMana': return Math.min(result.fullLife, result.maxMana);
    case 'lightRadius': return round(result.lightRadiusPct * 100);
    case 'positiveLightRadius': return Math.max(0, round(result.lightRadiusPct * 100));
    case 'energyShield': return Math.floor(result.energyShield);
    case 'higherDexterity': return Number(result.dexterity > result.intelligence);
    case 'block': return round(Math.min(.9, .75 + (result.maxBlock || 0), result.block) * 100);
    default: return result[line.attribute];
  }
}

function applyScaling(result, s, phase, shieldDefences) {
  const tags = SKILLS.find(skill => skill.id === s.skillId)?.tags ?? [];
  const isAttack = tags.includes('攻击');
  for (const item of Object.values(s.equipment)) {
    const def = pobUniqueDefinition(item);
    if (!def?.[phase] || result.minionShield && item === s.equipment.offhand) continue;
    for (const i of def[phase]) {
      const line = def.lines[i];
      const weight = effectCount(line, item, s, isAttack);
      if (!weight || replacedImplicit(item, line)) continue;
      if (line.skillTag && !tags.includes(line.skillTag)) continue;
      if (line.blockOverride) {
        const key = line.keys[0];
        const cap = key === 'block' ? result.maxBlock : result.maxSpellBlock;
        result[key] = line.blockOverride === 'none' ? 0 : Math.min(.9, .75 + (cap || 0));
        continue;
      }
      const values = numbersFor(line, item.uniqueValues[i]);
      if (line.life) {
        result.uniqueLifeChecks ??= {
          low: !!result.onLowLife || !!result.countAsLowLife,
          full: s.playerHp >= result.maxHp || !!result.countAsFullLife,
        };
        if (!result.uniqueLifeChecks[line.life]) continue;
      }
      const amount = scalingAmount(line, result, shieldDefences);
      if (!amount) continue;
      const cap = line.capped ? values.pop() : Infinity;
      const divisor = line.proportional || line.life || line.perUnit ? 1 : values.pop();
      const count = line.threshold ? Number(amount >= divisor) : Math.floor(amount / divisor);
      if (!count) continue;
      const handWeight = line.withWeapon && result.dualWielding ? .5 : weight;
      for (const [index, key] of line.keys.entries()) {
        const value = Math.min(cap, (values[index] ?? values[0]) * count) * line.scale;
        const added = (line.proportional ? Math.floor(value) : value) * handWeight;
        if (key === 'lessDamageTaken') result[key] = 1 - (1 - (result[key] || 0)) * (1 - added);
        else mergeStatValue(result, key, added);
      }
    }
  }
}

// 未映射词条的中文说明（条件通道真生效或如实标注未生效的逐条登记）。
const UNMAPPED_LINE_ZH = {
  "Moving while Bleeding doesn't cause you to take extra Damage":
    '流血时移动不额外掉血',
  'Bleeding on you expires 75% slower while Moving':
    '移动时身上的流血消退慢 75%',
  'Cannot be Poisoned while Bleeding': '流血时不能被中毒',
  'Cannot be Stunned while Bleeding': '流血时不能被眩晕',
  '20% increased Movement Speed while Bleeding':
    '流血时移动速度提高 20%',
};

function rolledText(line, values, note) {
  const suffix = note ? `（${note}）` : '';
  if (line.flag) return `${line.label}${suffix}`;
  if (!line.mapped) {
    const zh = translatedLineText(line.text, values);
    if (zh) return `${zh}${suffix}`;
    if (UNMAPPED_LINE_ZH[line.text]) return `${UNMAPPED_LINE_ZH[line.text]}${suffix}`;
    let index = 0;
    const text = line.text.replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, () => String(values[index++]));
    return `${text.replaceAll('+-', '-')}${suffix}`;
  }
  const numbers = numbersFor(line, values);
  if (line.capped) numbers.pop();
  if (line.perLevels || line.timeInText || line.attribute && !line.proportional && !line.perUnit) numbers.pop();
  const value = numbers[0] * Math.sign(line.scale);
  const amount = numbers.length > 1 ? numbers.join('–') : `${value > 0 ? '+' : ''}${value}${Math.abs(line.scale) === .01 ? '%' : ''}`;
  const official = numbers.length > 1
    ? officialModLine(line.label, amount, {pair: true})
    : Math.abs(line.scale) === .01
      ? officialModLine(line.label, value, {percent: true})
      : officialModLine(line.label, value);
  return `${official}${suffix}`;
}

export function pobUniqueLines(item) {
  const def = pobUniqueDefinition(item);
  if (!def) return [];
  // Special generation detail rides on the owning line's text so line
  // count/original stay aligned with the definition (registry indexing).
  const suffixFor = text => {
    if (item.unveiledMods && /Unveiled Modifier magnitudes/.test(text))
      return ' · 揭露：' + item.unveiledMods.map(mod => pobModText(mod))
        .join('；');
    if (item.talismanEnchants && /Enchantment Modifier magnitudes/.test(text))
      return ' · 附魔：' + item.talismanEnchants
        .map(id => talismanEnchantById.get(id)?.text).filter(Boolean)
        .join('；');
    if (item.eternalStruggle && /^(Searing Exarch|Eater of Worlds) Item$/.test(text)) {
      const {emberRank, ichorRank} = item.eternalStruggle;
      const names = ['低阶', '高阶', '宏伟', '卓越'];
      const rank = text.startsWith('Searing') ? emberRank : ichorRank;
      const dominant = text.startsWith('Searing')
        ? emberRank > ichorRank : ichorRank > emberRank;
      return ` · 异能隐式${names[rank - 1]}（${rank} 阶）`
        + (dominant ? ' · 支配' : '');
    }
    if (item.perfidyBannerMods && /Two random Banner buff mods/.test(text))
      return '：' + item.perfidyBannerMods
        .map(rolled => perfidyModById.get(rolled.id)?.text(rolled.value))
        .filter(Boolean).join('；');
    return '';
  };
  return def.lines.flatMap((sourceLine, index) => {
    const line = runtimeLine(sourceLine);
    // 运行时补映射的词条已生效，不受注册表旧状态标注（重跑审计后注册表同步）。
    const {code, note} = !sourceLine.mapped && line.mapped
      ? {code:'.', note:null}
      : uniqueLineAnnotation(def, index);
    return replacedImplicit(item, line) ? [] : [{
    text:rolledText(line, item.uniqueValues[index], note)
      + suffixFor(line.text),
    original:line.text,
    implicit:line.implicit, mapped:line.mapped, code, note,
  }];
  });
}
