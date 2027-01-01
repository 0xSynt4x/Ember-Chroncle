// Unique flasks and tinctures (B10). Defs come from the generated
// src/data/unique-flask-data.mjs (PoB vendor modern variants). An
// instance is {rarity:'unique', unique:defId, values:[rolled ranges in
// line order], affixes:[], uniqueMods:{...}}; Cinderswallow Urn also
// stores recoverIndex/craftedIndex. During-effect numbers scale with
// flask effect (flaskEffectScale); on-use fixed amounts do not. The
// Wine of the Prophet divination buff is not a flask effect and does
// not scale with flask effect or duration (original rule).
import {UNIQUE_FLASK_DEFS, UNIQUE_TINCTURE_DEFS, uniqueFlaskDef,
  uniqueTinctureDef} from '../data/unique-flask-data.mjs';
import {flaskBase, flaskChargesMax, flaskEffectScale,
  flaskSelfMods} from './flasks.mjs';
import {tinctureBase} from './tinctures.mjs';
import {post319UniqueVersion} from '../data/version-exclusions.mjs';
import {translatedLineText} from './equipment-text.mjs';
import {hexRarityFactor} from '../combat/monster-mods.mjs';

export const UNIQUE_FLASK_CHANCE = .02;
// Whole-item pool exclusions: data stays importable/displayable, the
// item never drops. Rotgut is excluded at import time (Quicksilver
// base not implemented, user decision). Mightblood Ire's only explicit
// line besides burn rate is melee splash, which has no effect in the
// single-target model; per the no-fake-effect rule it stays out of the
// pool until the user decides otherwise.
export const UNIQUE_FLASK_POOL_EXCLUSIONS = {
  'mightblood-ire': '近战溅射在单体模型无额外效果，整件不进池待用户定夺',
};
const rangeRe = /\((-?\d+(?:\.\d+)?)-(-?\d+(?:\.\d+)?)\)/g;
function lineRanges(line) {
  return [...line.matchAll(rangeRe)].map(m => {
    const a = Number(m[1]), b = Number(m[2]);
    return [Math.min(a, b), Math.max(a, b)];
  });
}
export function uniqueFlaskLines(item) {
  const def = uniqueFlaskDef(item.unique) || uniqueTinctureDef(item.unique);
  if (!def) return [];
  const lines = [...def.lines];
  if (def.recoverLines) lines.push(def.recoverLines[item.recoverIndex || 0]);
  if (def.craftedLines) lines.push(def.craftedLines[item.craftedIndex || 0]);
  return lines;
}
// Rolled values in line order; tincture implicit lines are not part of
// values (the base implicit rolls separately into item.implicit).
function valueLines(def, item) {
  const lines = def.lines.slice(def.implicits || 0);
  if (def.recoverLines) lines.push(def.recoverLines[item?.recoverIndex || 0]);
  if (def.craftedLines) lines.push(def.craftedLines[item?.craftedIndex || 0]);
  return lines;
}
// Line kinds drive original colours: implicit/explicit blue, the crafted
// line (Cinderswallow Urn) light blue.
export function uniqueFlaskDisplayLineDetails(item) {
  const def = uniqueFlaskDef(item.unique) || uniqueTinctureDef(item.unique);
  if (!def) return [];
  const rawLines = uniqueFlaskLines(item);
  let vi = 0;
  return rawLines.map((line, i) => {
    const kind = def.craftedLines && i === rawLines.length - 1 ? 'crafted'
      : i < (def.implicits || 0) ? 'implicit' : 'explicit';
    if (i < (def.implicits || 0) && uniqueTinctureDef(item.unique))
      return {text: line, kind};
    const zh = translatedLineText(line);
    const text = (zh ?? line).replace(rangeRe, () => {
      const v = item.values?.[vi++];
      return v === undefined ? '?' : String(Math.round(v * 100) / 100);
    });
    return {text, kind};
  });
}
// Self-modifying lines parsed into item.uniqueMods at roll time; the
// same parser backs the coverage audit. Values are consumed in order.
export function parseUniqueSelfMods(def, item) {
  const out = {};
  let vi = 0;
  const next = () => item.values[vi++];
  for (const line of valueLines(def, item)) {
    const ranges = lineRanges(line).length;
    const take = () => { const v = next(); return v; };
    let m;
    if ((m = line.match(/Charges per use/))) {
      const v = ranges ? take() : Number(line.match(/(\d+)%/)?.[1] || 0);
      out.chargesUsePct = (out.chargesUsePct || 0) +
        (line.includes('reduced') ? -v : v) / 100;
    } else if (/less Duration/.test(line)) {
      out.durationLessPct = (out.durationLessPct || 0) + take() / 100;
    } else if (/Duration/.test(line) && /increased|reduced/.test(line)) {
      const v = ranges ? take() : Number(line.match(/(\d+)%/)?.[1] || 0);
      out.durationPct = (out.durationPct || 0) +
        (line.includes('reduced') ? -v : v) / 100;
    } else if (/Amount Recovered|Life Recovered/.test(line)) {
      const v = ranges ? take() : Number(line.match(/(\d+)%/)?.[1] || 0);
      out.recoveryPct = (out.recoveryPct || 0) +
        (line.includes('reduced') ? -v : v) / 100;
    } else if (/Recovery rate/.test(line)) {
      const v = ranges ? take() : Number(line.match(/(\d+)%/)?.[1] || 0);
      out.recoveryRatePct = (out.recoveryRatePct || 0) +
        (line.includes('reduced') ? -v : v) / 100;
    } else if (/to Maximum Charges/.test(line)) {
      out.maxChargesFlat = (out.maxChargesFlat || 0) +
        (ranges ? take() : Number(line.match(/\+(\d+)/)?.[1] || 0));
    } else if (/increased Charge Recovery/.test(line)) {
      out.chargeRecoveryPct = (out.chargeRecoveryPct || 0) + take() / 100;
    } else if (/^Instant Recovery$/.test(line)) {
      out.instant = true;
    } else if (/Consumes Maximum Charges/.test(line)) {
      out.consumeMaxCharges = true;
    } else if (/Mana Burn rate/.test(line)) {
      const v = ranges ? take() : 0;
      out.burnRatePct = (out.burnRatePct || 0) +
        (line.includes('reduced') ? -Math.abs(v) : v) / 100;
    } else if (/Does not inflict Mana Burn over time/.test(line)) {
      out.noBurnOverTime = true;
    } else {
      for (let i = 0; i < ranges; i++) next();
    }
  }
  return out;
}
function pickDef(random, defs) {
  // Weight by name so multi-variant items (Vinktar, Stormblood) do not
  // crowd out single-def items: pick a name, then a variant of it.
  const names = [...new Set(defs.map(d => d.name))];
  const name = names[Math.floor(random() * names.length)];
  const variants = defs.filter(d => d.name === name);
  return variants[Math.floor(random() * variants.length)];
}
function rollValues(random, def, item) {
  const values = [];
  for (const line of valueLines(def, item))
    for (const [lo, hi] of lineRanges(line))
      values.push(lo + random() * (hi - lo));
  return values;
}
export function rollUniqueFlask(random, {level = 1, id, defId} = {}) {
  // 3.20+ 新增传奇药剂不进掉落池（defId 直给是系统/测试入口，不封）
  const pool = UNIQUE_FLASK_DEFS.filter(d => !post319UniqueVersion(d.name));
  const def = defId ? uniqueFlaskDef(defId) : pickDef(random, pool);
  const item = {id: id || 'flask-' + Math.floor(random() * 1e9),
    baseId: def.baseId, name: def.name, level, rarity: 'unique',
    quality: 0, affixes: [], unique: def.id};
  if (def.recoverLines) item.recoverIndex =
    Math.floor(random() * def.recoverLines.length);
  if (def.craftedLines) item.craftedIndex =
    Math.floor(random() * def.craftedLines.length);
  if (def.implicits === 0) item.baseBuff = false;
  item.values = rollValues(random, def, item);
  item.uniqueMods = parseUniqueSelfMods(def, item);
  return item;
}
export function rollUniqueTincture(random, {level = 1, id, defId} = {}) {
  // 酊剂整类 3.23 才有：随机池为空（掉落入口已封），defId 直给保留
  // 系统可用（已有存档/测试）。无 defId 时返回 null。
  const pool = UNIQUE_TINCTURE_DEFS.filter(
    d => !UNIQUE_FLASK_POOL_EXCLUSIONS[d.id] && !post319UniqueVersion(d.name));
  if (!defId && !pool.length) return null;
  const def = defId ? uniqueTinctureDef(defId) : pickDef(random, pool);
  const base = tinctureBase(def.baseId);
  const implicit = base.implicit.map(d => ({stat: d.stat,
    value: d.min + random() * (d.max - d.min)}));
  const item = {id: id || 'tincture-' + Math.floor(random() * 1e9),
    kind: 'tincture', baseId: def.baseId, name: def.name, level,
    rarity: 'unique', quality: 0, affixes: [], implicit, unique: def.id};
  item.values = rollValues(random, def, item);
  item.uniqueMods = parseUniqueSelfMods(def, item);
  return item;
}
export function uniqueFlaskRequiresLevel(item) {
  const def = uniqueFlaskDef(item.unique);
  if (!def) return 0;
  return Math.max(def.requiresLevel || 0, flaskBase(def.baseId)?.reqLevel || 0);
}
export function uniqueTinctureRequiresLevel(item) {
  return uniqueTinctureDef(item.unique)?.requiresLevel || 0;
}
// Single requirement口径 for every flask/tincture (equip判定与界面
// 显示共用): unique defs may raise the base requirement (e.g. Rumi's
// 68 on a Granite base), otherwise the base reqLevel rules — Lion's
// Roar is a Granite Flask, Requires Level 27 in the original.
export function flaskRequiresLevel(item) {
  if (!item) return 0;
  if (item.kind === 'tincture') return uniqueTinctureRequiresLevel(item);
  if (item.rarity === 'unique') return uniqueFlaskRequiresLevel(item);
  return flaskBase(item.baseId)?.reqLevel || 0;
}
// Active unique flask slots, deduped by def (same unique twice does
// not stack; the longest remaining effect wins).
export function activeUniqueFlaskSlots(s) {
  const byDef = new Map();
  for (const slot of s.flasks || []) {
    const f = slot?.flask;
    if (!f || f.kind === 'tincture' || f.rarity !== 'unique'
      || slot.activeUntil <= s.elapsed) continue;
    const prev = byDef.get(f.unique);
    if (!prev || slot.activeUntil > prev.activeUntil) byDef.set(f.unique, slot);
  }
  return [...byDef.values()];
}
export function activeUniqueFlask(s, defId) {
  return activeUniqueFlaskSlots(s).find(slot => slot.flask.unique === defId);
}
// Rolled value of the nth range across the item's value lines.
export function uniqueValue(item, index) {
  return item.values?.[index] || 0;
}
const scaleOf = (slot, stats) => flaskEffectScale(slot.flask, stats);
// Unified flask charge gain: own increased-gained / charge-recovery
// pools, global flaskChargeGainPct, and the Overflowing Chalice
// other-flask bonus. A flask gains no charges while any Overflowing
// Chalice effect is active if it is itself an Overflowing Chalice.
export function gainFlaskSlotCharges(s, slot, amount, stats = {},
  {extraGainPct = 0} = {}) {
  const f = slot?.flask;
  if (!f || f.kind === 'tincture' || !(amount > 0)) return 0;
  const overflowing = activeUniqueFlask(s, 'the-overflowing-chalice');
  if (overflowing && f.unique === 'the-overflowing-chalice') return 0;
  const self = flaskSelfMods(f);
  let mult = (1 + self.chargeGainPct) * (1 + self.chargeRecoveryPct)
    * (1 + (stats.flaskChargeGainPct || 0)) * (1 + extraGainPct);
  if (overflowing)
    mult *= 1 + uniqueValue(overflowing.flask, 0) / 100
      * scaleOf(overflowing, stats);
  const before = slot.charges;
  slot.charges = Math.min(flaskChargesMax(f), slot.charges + amount * mult);
  return slot.charges - before;
}
export function gainAllFlaskCharges(s, amount, stats = {}, opts = {}) {
  let gained = 0;
  for (const slot of s.flasks || [])
    gained += gainFlaskSlotCharges(s, slot, amount, stats, opts);
  return gained;
}
// Signature fragment so cached stats refresh when the set of active
// unique flasks / tincture burn / divination buff / enemy ailment
// gates change.
export function uniqueFlaskSignature(s) {
  const e = s.enemy;
  const tincture = (s.flasks || []).find(slot => slot?.flask?.kind === 'tincture'
    && slot.tinctureActiveUntil > s.elapsed);
  return [
    activeUniqueFlaskSlots(s).map(slot => slot.flask.unique).sort().join('+'),
    tincture ? `${tincture.flask.unique || tincture.flask.baseId}:${
      Math.floor(tincture.manaBurn || 0)}` : '',
    s.divinationBuff && s.divinationBuff.until > s.elapsed
      ? s.divinationBuff.id : '',
    s.doctorBuff && s.doctorBuff.until > s.elapsed ? 'doctor' : '',
    e?.hp > 0 && e.igniteRate > 0 ? 1 : 0,
    e?.hp > 0 && e.shock > 0 ? 1 : 0,
    e?.hp > 0 && e.chillUntil > s.elapsed ? 1 : 0,
    e?.hp > 0 && e.frozen > 0 ? 1 : 0,
    Math.min(15, e?.playerWitherStacks || 0),
    s.writhingWorms || 0,
  ].join('|');
}

// Wine of the Prophet divination buffs: 40 equally weighted buffs,
// 20 seconds, one at a time, no flask-effect/duration scaling (PoE
// Wiki list, verified 2026-12-27; The Doctor's stolen modifiers last
// 60 seconds). Lines with no system in this game (fishing quantity,
// stealth, character size, knockback immunity) are listed in
// DIVINATION_DEAD_LINES and reported, never faked.
export const DIVINATION_BUFFS = [
  ['arrogance-of-the-vaal', '瓦尔的傲慢'],
  ['a-chilling-wind', '刺骨寒风'],
  ['abandoned-wealth', '被遗弃的财富'],
  ['alivias-grace', '艾莉薇亚的恩典'],
  ['astral-protection', '星界庇护'],
  ['baited-expectations', '诱饵的期望'],
  ['beauty-through-death', '死亡之美'],
  ['boon-of-justice', '正义的恩赐'],
  ['burning-blood', '燃烧之血'],
  ['chaotic-disposition', '混沌性情'],
  ['council-of-cats', '猫之议会'],
  ['dark-temptation', '黑暗诱惑'],
  ['doedres-madness', '多德雷的疯狂'],
  ['earth-drinker', '大地饮者'],
  ['house-of-mirrors', '镜屋'],
  ['humility', '谦卑'],
  ['her-mask', '她的面具'],
  ['hunters-reward', '猎人的报酬'],
  ['lonely-warrior', '孤独战士'],
  ['loyalty', '忠诚'],
  ['might-is-right', '强权即公理'],
  ['poisoned-faith', '毒化信仰'],
  ['rats', '鼠群'],
  ['the-beast', '野兽'],
  ['the-betrayal', '背叛'],
  ['the-coming-storm', '将至的风暴'],
  ['the-conduit', '导体'],
  ['the-darkest-dream', '至暗之梦'],
  ['the-demoness', '女恶魔'],
  ['the-doctor', '医生'],
  ['three-faces-in-the-dark', '黑暗中的三张面孔'],
  ['tranquillity', '宁静'],
  ['the-web', '蛛网'],
  ['the-enthusiasts', '狂热者'],
  ['the-escape', '逃脱'],
  ['the-feast', '盛宴'],
  ['the-life-thief', '生命窃贼'],
  ['the-lunaris-priestess', '月影女祭司'],
  ['the-scavenger', '拾荒者'],
  ['the-throne', '王座'],
];
export const DIVINATION_DEAD_LINES = {
  'baited-expectations': '钓鱼数量 +50%（无钓鱼系统）',
  'council-of-cats': '隐匿 +100%（无隐匿系统）',
  rats: '体型 -10%（无体型系统）',
  'the-throne': '不能被击退（玩家无击退系统）',
};
export const divinationActive = s =>
  s.divinationBuff && s.divinationBuff.until > s.elapsed
    ? s.divinationBuff.id : null;
const enemyIgnited = s => s.enemy?.hp > 0 && (s.enemy.ailments || [])
  .some(a => a.kind === 'ignite' && a.rate > 0 && a.remaining > 0);
// Stats from the active divination buff (+ Doctor stolen modifiers).
// Event-driven parts settle in the hit/kill/skill hooks below.
export function divinationStats(s) {
  const out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  if (s.doctorBuff && s.doctorBuff.until > s.elapsed)
    for (const [k, v] of Object.entries(s.doctorBuff.mods || {})) add(k, v);
  switch (divinationActive(s)) {
    case 'arrogance-of-the-vaal':
      add('chaosResistance', .75); add('physicalTakenAsChaos', .2); break;
    case 'a-chilling-wind': add('allDamageCanChill', 1); break;
    case 'abandoned-wealth': add('itemRarity', .5); break;
    case 'alivias-grace':
      add('evasionRating', 4000); add('movementSpeed', .2); break;
    case 'astral-protection': add('lifeAsExtraES', .3); break;
    case 'baited-expectations': add('castSpeed', .5); break;
    case 'beauty-through-death':
      add('curseEffectPct', .5);
      add('fireResistance', .5); add('coldResistance', .5);
      add('lightningResistance', .5); break;
    case 'boon-of-justice':
      add('cannotBeStunned', 1); add('igniteImmune', 1);
      add('freezeImmune', 1); add('chillImmune', 1); add('shockImmune', 1);
      break;
    case 'burning-blood':
      add('extraPhysFire', .5); add('extraColdAsFire', .5);
      add('extraLightningAsFire', .5); add('firePenetration', .25); break;
    case 'chaotic-disposition':
      add('hitLuckyFlask', 1); add('enemyHitUnluckyFlask', 1); break;
    case 'council-of-cats':
      add('attackSpeed', .2); add('castSpeed', .2);
      add('critChancePct', 1); add('avoidAllDamageChance', .15); break;
    case 'doedres-madness': add('additionalCurse', 1); break;
    case 'earth-drinker': add('armor', 4000); break;
    case 'house-of-mirrors': add('doubleDamageChance', 1); break;
    case 'humility':
      add('lifeRegenPct', .1); add('manaRegenFraction', .1);
      add('esRegenPct', .1); break;
    case 'hunters-reward': {
      add('freezeChance', .5); add('shockChance', .5); add('igniteChance', .5);
      const e = s.enemy;
      const kinds = e?.hp > 0
        ? (enemyIgnited(s) ? 1 : 0) + (e.shock > 0 ? 1 : 0)
          + ((e.chillTime > 0 || e.frozen > 0) ? 1 : 0) : 0;
      if (kinds) add('elementalDamagePct', .5 * kinds);
      break;
    }
    case 'loyalty':
      add('attackSpeed', .3); add('castSpeed', .3); add('damagePct', .5);
      add('minionAttackSpeed', .3); add('minionPct', .5); break;
    case 'might-is-right': add('alwaysCritFlask', 1); break;
    case 'poisoned-faith':
      add('allDamageCanPoison', 1); add('poisonChance', 1); break;
    case 'rats':
      add('attackSpeed', .15); add('critChancePct', .75);
      add('evasionRatingPct', 1.5); add('itemRarity', .25);
      add('movementSpeed', .1); break;
    case 'the-beast': add('flaskLifeRecoveryRatePct', 2); break;
    case 'the-betrayal': add('critChancePct', 1); add('critMulti', 1); break;
    case 'the-coming-storm':
      add('physicalTakenAsLightning', .75); add('lightningResistance', .75);
      break;
    case 'the-conduit':
      add('attackLightningMin', 1); add('attackLightningMax', 300);
      add('spellLightningMin', 1); add('spellLightningMax', 300); break;
    case 'the-darkest-dream': {
      const stacks = Math.min(15, s.enemy?.playerWitherStacks || 0);
      if (stacks) add('enemyElementalDamageTakenPct', .04 * stacks);
      break;
    }
    case 'the-feast':
      add('critMulti', .1 * (s.charges?.stacks?.power?.length || 0)); break;
    case 'the-lunaris-priestess': add('additionalProjectiles', 4); break;
    case 'the-scavenger':
      add('areaOfEffectPct', .5); add('areaPct', 1); break;
    case 'three-faces-in-the-dark':
      add('attackSpeed', .3); add('castSpeed', .3); add('movementSpeed', .3);
      break;
    case 'tranquillity':
      add('allDamageCanShock', 1); add('shockEffectPct', 1); break;
    case 'the-web':
      add('armorPct', 1); add('evasionRatingPct', 1);
      add('energyShieldPct', 1); add('damagePct', 1); break;
    case 'the-enthusiasts':
      add('auraAreaPct', .5); add('auraEffectPct', .5); break;
    case 'the-escape': add('movementSpeed', .5); break;
    case 'the-throne':
      add('actionSpeedFloor', 1); add('cannotBeStunned', 1); break;
    default: break;
  }
  return out;
}
// During-effect stats of active unique flasks. `stats` is the stats
// object built so far (after base flask buffs) for Wise Oak's uncapped
// resistance comparison. Event-driven lines settle in hooks below.
export function activeUniqueFlaskStats(s, stats = {}) {
  const out = {};
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  for (const slot of activeUniqueFlaskSlots(s)) {
    const f = slot.flask, v = i => uniqueValue(f, i);
    const scale = scaleOf(slot, stats);
    switch (f.unique) {
      case 'laviangas-spirit': add('flaskFreeSkills', 1); break;
      case 'replica-laviangas-spirit':
        add('attackSpeed', v(1) / 100 * scale);
        add('castSpeed', v(2) / 100 * scale);
        add('flaskManaCostPct', .1 * scale); break;
      case 'wellwater-phylactery': add('vaalEsRechargeNotDelayed', 1); break;
      case 'divination-distillate':
        add('itemRarity', v(0) / 100 * scale);
        add('lightRadiusPct', .25 * scale);
        add('fireResistance', .1 * scale); add('coldResistance', .1 * scale);
        add('lightningResistance', .1 * scale); break;
      case 'atziris-promise':
        add('extraElementChaos', v(0) / 100 * scale);
        add('extraPhysChaos', v(1) / 100 * scale);
        add('chaosLifeLeech', .02 * scale); break;
      case 'progenesis': add('progenesisFlask', 1); break;
      case 'bottled-faith':
        // Ground-condition bonuses and the consecrated body are
        // permanent during the flask effect (2026-12-31): the enemy
        // counts as on consecrated ground and the player keeps the
        // ground's regeneration/curse reduction for the whole effect.
        add('enemyDamageTakenPct', v(1) / 100 * scale);
        add('critChancePct', v(2) / 100 * scale);
        add('consecratedFlaskGround', 1);
        break;
      case 'coralitos-signature':
        add('poisonChance', .25 * scale);
        add('critNoExtraDamage', 1);
        add('poisonDotMultiplierFromCrit', v(0) / 100 * scale); break;
      case 'cinderswallow-urn': {
        if (enemyIgnited(s)) {
          add('enemyDamageTakenPct', v(1) / 100 * scale);
          if (f.craftedIndex === 6) add('enemyDamageTakenPct', .1 * scale);
        }
        const crafted = f.craftedIndex;
        if (crafted === 0) add('lifeRecoup', .15 * scale);
        else if (crafted === 1) add('itemRarity', v(3) / 100 * scale);
        else if (crafted === 2) add('stunAvoidance', .5 * scale);
        else if (crafted === 3) add('lifeRegenPct', .03 * scale);
        else if (crafted === 4)
          add('reducedReflectedDamageTakenPct', v(3) / 100 * scale);
        else if (crafted === 5) add('physicalDamageCanIgnite', 1);
        else if (crafted === 7) add('additionalCurse', 1);
        else if (crafted === 9) add('cinderswallowIgniteLeech', 1);
        break;
      }
      case 'dying-sun':
        add('areaOfEffectPct', v(2) / 100 * scale);
        add('additionalProjectiles', 2); break;
      case 'kiaras-determination':
        add('freezeImmune', 1); add('chillImmune', 1);
        add('curseImmune', 1); add('cannotBeStunned', 1); break;
      case 'lions-roar': add('meleePhysicalMoreFlaskPct', v(0) / 100 * scale); break;
      case 'rumis-concoction':
        add('block', v(0) / 100 * scale);
        add('spellBlock', v(1) / 100 * scale); break;
      case 'replica-rumis-concoction':
        add('block', v(0) / 100 * scale);
        add('spellBlock', v(1) / 100 * scale);
        add('petrifiedFlask', 1); break;
      case 'sins-rebirth':
        add('physToChaos', 1); add('unholyMightActive', 1); break;
      case 'the-sorrow-of-the-divine':
        add('lifeRecoveryFlaskToEs', 1); add('zealotsOath', 1); break;
      case 'replica-sorrow-of-the-divine':
        add('lifeRecoveryFlaskToEs', 1); add('eldritchBattery', 1); break;
      case 'soul-catcher':
        add('cannotGainManaFlask', 1);
        add('vaalFlaskCritPct', v(0) / 100 * scale);
        add('vaalFlaskDamagePct', v(1) / 100 * scale); break;
      case 'stormblood-sapphire': add('critColdAilmentsFlask', 1); break;
      case 'stormblood-topaz': add('critLightningAilmentsFlask', 1); break;
      case 'taste-of-hate':
        add('fireTakenAsCold', v(0) / 100 * scale);
        add('lightningTakenAsCold', v(0) / 100 * scale);
        add('extraPhysCold', v(1) / 100 * scale);
        add('chillAvoidance', .3 * scale);
        add('freezeAvoidance', .3 * scale); break;
      case 'vessel-of-vinktar-conversion':
        add('physToLightning', .5 * scale);
        add('lightningLifeLeech', .2 * scale);
        add('lightningManaLeech', .2 * scale); break;
      case 'vessel-of-vinktar-proliferation':
        add('shockEffectPct', v(1) / 100 * scale);
        add('lightningLifeLeech', .2 * scale);
        add('lightningManaLeech', .2 * scale); break;
      case 'vessel-of-vinktar-penetration':
        add('lightningPenetration', .06 * scale);
        add('lightningLifeLeech', .2 * scale);
        add('lightningManaLeech', .2 * scale); break;
      case 'vessel-of-vinktar-spells':
        add('spellLightningMin', v(1) * scale);
        add('spellLightningMax', v(2) * scale);
        add('lightningLifeLeech', .2 * scale);
        add('lightningManaLeech', .2 * scale); break;
      case 'vessel-of-vinktar-attacks':
        add('attackLightningMin', v(1) * scale);
        add('attackLightningMax', v(2) * scale);
        add('lightningLifeLeech', .2 * scale);
        add('lightningManaLeech', .2 * scale); break;
      case 'the-wise-oak': {
        const res = {Fire: stats.fireResistance || 0,
          Cold: stats.coldResistance || 0,
          Lightning: stats.lightningResistance || 0};
        const hi = Math.max(...Object.values(res));
        const lo = Math.min(...Object.values(res));
        for (const [el, value] of Object.entries(res)) {
          if (value === hi) add(el.toLowerCase() + 'Penetration',
            v(0) / 100 * scale);
          if (value === lo) add('wiseOakLess' + el, .06 * scale);
        }
        break;
      }
      case 'olroths-resolve':
        add('wardNoBreakFlask', 1); add('wardLessPct', .85); break;
      case 'starlight-chalice':
        add('nonDamagingAilmentEffect', v(1) / 100 * scale); break;
      case 'voranas-preparation': add('cullingStrike', .1); break;
      default: break;
    }
  }
  return out;
}
// Unique tincture stats while active. Global lines (rarity, cooldown
// recovery, fire damage taken) always apply; melee-only lines apply
// when the current skill is a melee weapon attack (same gate as the
// base tincture implicits).
export function uniqueTinctureStats(slot, stats = {}, melee = false) {
  const out = {};
  const f = slot?.flask;
  if (!f || f.rarity !== 'unique') return out;
  const add = (k, v) => { out[k] = (out[k] || 0) + v; };
  const v = i => uniqueValue(f, i);
  const burn = Math.floor(slot.manaBurn || 0);
  switch (f.unique) {
    case 'the-battle-within':
      add('itemRarity', Math.min(1, burn * v(0) / 100));
      if (melee) add('cullingStrike', .1);
      break;
    case 'sap-of-the-seasons':
      add('globalCooldownRecovery', v(0) / 100);
      if (melee) add('elementalPenetration', Math.min(2, burn / 100));
      break;
    case 'wildfire-phloem':
      add('fireDamageTakenFlatPerBurn', burn);
      break;
    default: break;
  }
  return out;
}

// ---- Event hooks. ctx supplies engine-owned effects:
// {rng, stats, grantCharge(type), createGround(kind,dur), smoke(dur),
//  restoreWard(), taunt(), chilledGround(dur), exposure(type),
//  gainSouls(n), log(text)}; missing ctx members are skipped so unit
// tests can drive the hooks directly.
const chargeCount = (s, type) => s.charges?.stacks?.[type]?.length || 0;
export function flaskImplicitOnUse(s, slot, duration, ctx = {}) {
  const base = flaskBase(slot.flask.baseId);
  if (slot.flask.baseBuff === false) return;
  switch (base?.implicitOnUse) {
    case 'taunt': ctx.taunt?.(); break;
    case 'chilledGround': ctx.chilledGround?.(duration); break;
    case 'smokeCloud': ctx.smoke?.(duration); break;
    case 'consecratedGround': ctx.createGround?.('consecrated', duration); break;
    case 'restoreWard': ctx.restoreWard?.(); break;
    default: break;
  }
}
// On-use settlement for a unique flask. Returns true when stats must
// refresh. slot.activeUntil/duration are already set by the engine.
export function uniqueFlaskOnUse(s, slot, duration, ctx = {}) {
  const f = slot.flask;
  if (f.rarity !== 'unique') return false;
  const stats = ctx.stats || {};
  const v = i => uniqueValue(f, i);
  const rng = ctx.rng || Math.random;
  switch (f.unique) {
    case 'blood-of-the-karui':
      slot.endEffect = 'fullLife'; slot.endEffectAt = slot.activeUntil; break;
    case 'doedres-elixir': {
      s.barrier = Math.max(0, (s.barrier || 0)
        - .8 * (stats.barrierMax || 0));
      const chaos = .5 * (stats.maxHp || 0)
        * Math.max(0, 1 - (stats.chaosResistance || 0));
      if (!stats.chaosImmune) s.playerHp -= chaos;
      for (const [i, type] of [[1, 'endurance'], [2, 'frenzy'], [3, 'power']])
        for (let n = 0; n < Math.round(v(i)); n++) ctx.grantCharge?.(type);
      break;
    }
    case 'wellwater-phylactery':
      s.playerHp -= (stats.maxHp || 0) * v(3) / 100;
      ctx.startEsRecharge?.();
      break;
    case 'the-writhing-jar':
      s.writhingWorms = Math.min(100, (s.writhingWorms || 0) + 2); break;
    case 'coruscating-elixir': {
      const removed = Math.max(0, s.playerHp - 1);
      s.playerHp = 1;
      s.coruscatingEsRate = removed / 2;
      s.coruscatingEsUntil = s.elapsed + 2;
      break;
    }
    case 'forbidden-taste':
        s.playerHp = Math.min(stats.maxHp || s.playerHp,
          s.playerHp + (stats.maxHp || 0) * v(0) / 100);
      break;
    case 'lions-roar': {
      const e = s.enemy;
      if (e?.hp > 0) {
        e.distance = Math.min(40, (e.distance || 0) + 10);
        if (rng() < .75) e.fleeUntil = s.elapsed + 2;
      }
      break;
    }
    case 'replica-rumis-concoction': ctx.grantCharge?.('endurance'); break;
    case 'sins-rebirth':
      if (s.playerAilments?.ignite > 0) {
        s.playerAilments.ignite = 0; s.playerAilments.rate = 0;
        s.igniteImmuneUntil = Math.max(s.igniteImmuneUntil || 0,
          s.elapsed + 4);
      }
      break;
    case 'soul-ripper': ctx.gainSouls?.(slot.chargesConsumed || 0); break;
    case 'witchfire-brew': slot.curseAura = 'mechanic-curse-abyss'; break;
    case 'replica-witchfire-brew': slot.curseAura = 'pob-vulnerability'; break;
    case 'wine-of-the-prophet': {
      const [id, name] = DIVINATION_BUFFS[
        Math.floor(rng() * DIVINATION_BUFFS.length)];
      s.divinationBuff = {id, name, until: s.elapsed + 20};
      ctx.log?.(`神谕增益：${name}（20 秒）`);
      break;
    }
    case 'elixir-of-the-unbroken-circle': {
      const n = chargeCount(s, 'endurance');
        s.playerHp = Math.min(stats.maxHp || s.playerHp,
          s.playerHp + (stats.maxHp || 0) * .04 * n);
      if (s.charges?.stacks?.endurance)
        s.charges.stacks.endurance.length =
          Math.min(n, s.charges.minimum?.endurance || 0);
      slot.enduranceAcc = 0;
      break;
    }
    case 'starlight-chalice': {
      const e = s.enemy;
      if (e?.hp > 0) {
        e.clusterExposure ??= {};
        for (const type of ['fire', 'cold', 'lightning'])
          e.clusterExposure[type] = s.elapsed + 4;
      }
      break;
    }
    case 'voranas-preparation':
      slot.endEffect = 'debilitate'; slot.endEffectAt = slot.activeUntil;
      slot.wardBreakWatch = s.wardBrokenUntil || 0;
      break;
    default: break;
  }
  return true;
}
// Per-tick settlement: degens, curse auras, Vinktar shock upkeep,
// endurance drip, Coruscating ES regen, Cinderswallow corpse charges,
// Vorana ward-break removal, end-of-effect triggers. Returns true
// when stats must refresh.
export function tickUniqueFlasks(s, stats, dt, ctx = {}) {
  let changed = false;
  const e = s.enemy;
  for (const slot of s.flasks || []) {
    const f = slot?.flask;
    if (!f || f.kind === 'tincture') continue;
    if (slot.endEffect && slot.endEffectAt <= s.elapsed) {
      if (slot.endEffect === 'fullLife' && s.playerHp > 0) s.playerHp = stats.maxHp;
      if (slot.endEffect === 'debilitate' && e?.hp > 0)
        e.debilitateUntil = s.elapsed + 2;
      slot.endEffect = null; changed = true;
    }
    if (slot.activeUntil <= s.elapsed) {
      if (slot.curseAura) { slot.curseAura = null; changed = true; }
      continue;
    }
    const scale = scaleOf(slot, stats);
    if (f.unique === 'coralitos-signature') {
      const dmg = 250 * scale * dt
        * Math.max(0, 1 - (stats.chaosResistance || 0));
      if (!stats.chaosImmune) s.playerHp -= dmg;
    } else if (f.unique === 'forbidden-taste') {
      const dmg = .25 * (stats.maxHp || 0) * scale * dt
        * Math.max(0, 1 - (stats.chaosResistance || 0));
      if (!stats.chaosImmune) s.playerHp -= dmg;
    } else if (f.unique === 'elixir-of-the-unbroken-circle') {
      slot.enduranceAcc = (slot.enduranceAcc || 0) + dt;
      while (slot.enduranceAcc >= 1) {
        slot.enduranceAcc -= 1; ctx.grantCharge?.('endurance');
      }
    } else if (f.unique === 'voranas-preparation'
      && (s.wardBrokenUntil || 0) > (slot.wardBreakWatch || 0)
      && s.wardBrokenUntil > s.elapsed) {
      slot.activeUntil = s.elapsed; slot.endEffect = null; changed = true;
    }
    if (slot.curseAura && e?.hp > 0 && !ctx.hexproof) {
      e.curseGems ??= {};
      const bossScale = hexRarityFactor(e);
      e.curseGems[slot.curseAura] = {
        until: slot.activeUntil, appliedAt: s.elapsed,
        duration: Math.max(0, slot.activeUntil - s.elapsed),
        level: 21, quality: 0,
        scale: (1 + (stats.curseEffectPct || 0)) * bossScale,
        flaskAura: true};
    }
    if (f.unique?.startsWith('vessel-of-vinktar')) {
      if (e?.hp > 0) {
        e.shock = Math.max(e.shock || 0, .1 * scale);
        e.shockTime = Math.max(e.shockTime || 0, dt + .1);
      }
      if (s.playerAilments && !stats.shockImmune) {
        s.playerAilments.shock = Math.max(s.playerAilments.shock || 0,
          dt + .1);
        s.vinktarShockUntil = slot.activeUntil;
      }
    }
    if (f.unique === 'cinderswallow-urn') {
      const consumed = s.allies?.corpsesConsumed || 0;
      const seen = slot.corpseConsumedSeen ?? consumed;
      if (consumed > seen && (s.ignitedCorpses || 0) > 0) {
        const n = Math.min(consumed - seen, s.ignitedCorpses);
        s.ignitedCorpses -= n;
        gainFlaskSlotCharges(s, slot, 5 * n, stats);
      }
      slot.corpseConsumedSeen = consumed;
    }
  }
  if (s.coruscatingEsUntil > s.elapsed && s.coruscatingEsRate > 0) {
    s.barrier = Math.min(stats.barrierMax || 0,
      (s.barrier || 0) + s.coruscatingEsRate * dt);
  }
  if (s.divinationBuff && s.divinationBuff.until <= s.elapsed
    && !s.divinationBuff.expired) {
    s.divinationBuff.expired = true; changed = true;
  }
  return changed;
}
// Player hit settlement. ctx: {rng, crit, melee, skill, damage,
// lightningShare, fullLifeBefore, grantCharge, applyWither}.
export function uniqueFlaskOnHit(s, stats, ctx = {}) {
  const rng = ctx.rng || Math.random;
  const e = s.enemy;
  // Writhing worms: a player hit destroys one worm, counting as a kill
  // for flask charges and kill recovery (single-target model).
  if ((s.writhingWorms || 0) > 0) {
    s.writhingWorms--;
    gainAllFlaskCharges(s, 1, stats);
    if (stats.lifeOnKillPct)
      s.playerHp = Math.min(stats.maxHp,
        s.playerHp + stats.maxHp * stats.lifeOnKillPct);
    if (stats.manaOnKillPct && !stats.cannotGainManaFlask)
      s.mana = Math.min(stats.manaCap, (s.mana || 0)
        + stats.maxMana * stats.manaOnKillPct);
    if (stats.esOnKillPct)
      s.barrier = Math.min(stats.barrierMax || 0, (s.barrier || 0)
        + (stats.barrierMax || 0) * stats.esOnKillPct);
    s.recent ??= {}; s.recent.kill = s.elapsed;
  }
  for (const slot of activeUniqueFlaskSlots(s)) {
    const f = slot.flask;
    if ((f.unique === 'stormblood-sapphire'
      || f.unique === 'stormblood-topaz') && ctx.crit
      && rng() < uniqueValue(f, 0) / 100)
      gainFlaskSlotCharges(s, slot, 1, stats);
    if (f.unique === 'lions-roar' && ctx.melee && e?.hp > 0)
      e.distance = Math.min(40, (e.distance || 0) + 5);
  }
  // Lightning mana leech (Vinktar): no native channel, settle here.
  if (stats.lightningManaLeech && ctx.damage > 0 && ctx.lightningShare > 0
    && !stats.cannotGainManaFlask)
    s.mana = Math.min(stats.manaCap, (s.mana || 0)
      + ctx.damage * ctx.lightningShare * stats.lightningManaLeech);
  switch (divinationActive(s)) {
    case 'a-chilling-wind': ctx.grantCharge?.('frenzy'); break;
    case 'doedres-madness':
      if (e?.hp > 0 && !ctx.hexproof) {
        e.curseGems ??= {};
        e.curseGems['pob-enfeeble'] = {until: s.elapsed + 4,
          appliedAt: s.elapsed, duration: 4, level: 21, quality: 0,
          scale: 1 + (stats.curseEffectPct || 0)};
      }
      break;
    case 'the-darkest-dream': ctx.applyWither?.(e, 2); break;
    case 'the-demoness':
      if (ctx.crit) s.unholyMightUntil = Math.max(s.unholyMightUntil || 0,
        s.elapsed + 4);
      break;
    case 'the-feast':
      if (!ctx.crit) ctx.grantCharge?.('power');
      break;
    default: break;
  }
  // Unique tincture melee-hit lines.
  const tincture = (s.flasks || []).find(slot => slot?.flask?.kind === 'tincture'
    && slot.tinctureActiveUntil > s.elapsed && slot.flask.rarity === 'unique');
  if (tincture && ctx.melee) {
    const f = tincture.flask;
    if (f.unique === 'the-battle-within')
      tincture.manaBurn = (tincture.manaBurn || 0) + 1;
    else if (f.unique === 'grasping-nightshade') {
      const stacks = Math.round(uniqueValue(f, 0));
      for (let i = 0; i < stacks; i++) ctx.applyWither?.(e, 2);
      if (e?.hp > 0 && rng() < uniqueValue(f, 1) / 100) {
        e.vineStacks = Math.min(10, (e.vineStacks || 0) + 1);
        e.vineUntil = s.elapsed + 4;
      }
    } else if (f.unique === 'wildfire-phloem' && e?.hp > 0) {
      const ignite = (e.ailments || []).find(a => a.kind === 'ignite'
        && a.rate > 0 && a.remaining > 0);
      if (ignite && rng() < uniqueValue(f, 0) / 100)
        ignite.remaining = Math.max(ignite.remaining, ignite.baseDuration || 4);
      if (ctx.fullLifeBefore)
        e.ashUntil = Math.max(e.ashUntil || 0,
          s.elapsed + uniqueValue(f, 1));
    }
  }
}
// Kill settlement. ctx: {rng, enemy, explode(chance,lifePct,type),
// monsterMods}. Returns nothing; engine calls before enemy is cleared.
export function uniqueFlaskOnKill(s, stats, ctx = {}) {
  const rng = ctx.rng || Math.random;
  const e = ctx.enemy || s.enemy;
  const ignited = e && (e.ailments || []).some(a => a.kind === 'ignite'
    && a.rate > 0 && a.remaining > 0);
  if (ignited) s.ignitedCorpses = (s.ignitedCorpses || 0) + 1;
  for (const slot of activeUniqueFlaskSlots(s)) {
    const f = slot.flask;
    if (f.unique === 'oriaths-end')
      ctx.explode?.(uniqueValue(f, 1) / 100, .1,
        ['fire', 'cold', 'lightning'][Math.floor(rng() * 3)]);
    if (f.unique === 'cinderswallow-urn') {
      const pct = uniqueValue(f, 2) / 100 * scaleOf(slot, stats);
      if (f.recoverIndex === 0)
        s.playerHp = Math.min(stats.maxHp, s.playerHp + stats.maxHp * pct);
      else if (f.recoverIndex === 1 && !stats.cannotGainManaFlask)
        s.mana = Math.min(stats.manaCap, (s.mana || 0) + stats.maxMana * pct);
      else if (f.recoverIndex === 2)
        s.barrier = Math.min(stats.barrierMax || 0, (s.barrier || 0)
          + (stats.barrierMax || 0) * pct);
      if (f.craftedIndex === 8 && ignited) {
        const rate = Math.max(...(e.ailments || [])
          .filter(a => a.kind === 'ignite').map(a => a.rate), 0);
        if (rate > 0) s.flaskIgniteSpreadRate = rate;
      }
    }
    if (f.unique === 'vessel-of-vinktar-proliferation'
      && e?.shock > 0 && e?.shockTime > 0 && e.shockOrigin)
      s.flaskShockSpread = {origin:{...e.shockOrigin},shockTime:e.shockTime};
  }
  const buff = divinationActive(s);
  if (buff === 'dark-temptation')
    ctx.explode?.(.5, .25, 'chaos');
  else if (buff === 'the-life-thief' && ctx.soulEater)
    ctx.soulEater();
  else if (buff === 'the-doctor' && e?.rarity === 'rare' && ctx.monsterMods)
    s.doctorBuff = {until: s.elapsed + 60,
      mods: doctorMods(ctx.monsterMods)};
}
// Doctor stolen rare modifiers mapped to player stats. Mods with no
// player-side equivalent (curse aura, hexproof, stun/slow immunity,
// berserk, ailment infliction) are not mapped; see final report.
export function doctorMods(fx) {
  const out = {};
  const add = (k, v) => { if (v) out[k] = (out[k] || 0) + v; };
  add('damagePct', fx.damagePct);
  add('attackSpeed', fx.speedPct); add('castSpeed', fx.speedPct);
  add('movementSpeed', fx.speedPct);
  add('fireResistance', fx.resist?.fire);
  add('coldResistance', fx.resist?.cold);
  add('lightningResistance', fx.resist?.lightning);
  add('chaosResistance', fx.resist?.chaos);
  add('critChancePct', fx.critChance ? fx.critChance / .05 : 0);
  add('block', fx.block);
  add('lifeLeech', fx.leech);
  add('physicalReduction', fx.physicalReduction);
  add('evasionRatingPct', fx.evasionPct);
  add('hpPct', fx.lifeMore);
  add('lifeRegenPct', fx.regenPct);
  add('additionalProjectiles', fx.projectiles);
  add('impaleChance', fx.impaleChance);
  add('reflectDamagePct', fx.reflect);
  return out;
}
// Skill-use settlement. ctx: {manaCost, vaal, runtime, rng}.
export function uniqueFlaskOnSkillUse(s, stats, ctx = {}) {
  const zerphi = activeUniqueFlask(s, 'zerphis-last-breath');
  if (zerphi && ctx.manaCost > 0)
    s.playerHp = Math.min(stats.maxHp, s.playerHp + ctx.manaCost
      * uniqueValue(zerphi.flask, 0) / 100 * scaleOf(zerphi, stats));
  if (ctx.vaal && ctx.runtime) {
    if (activeUniqueFlask(s, 'soul-catcher'))
      ctx.runtime.soulPreventionRemaining =
        (ctx.runtime.soulPreventionRemaining || 0) * .9;
    if (divinationActive(s) === 'her-mask'
      && (ctx.rng || Math.random)() < .75)
      ctx.refundSouls?.();
  }
}
// Coverage audit: every def line must be claimed by a settlement
// pattern below (self-mods, active stats, or an event hook), matching
// the B9 jewel audit. Returns unclaimed lines.
const CLAIMED = [
  /Charges per use|less Duration|increased Duration|reduced Duration/,
  /Amount Recovered|Life Recovered|Recovery rate|Instant Recovery/,
  /Maximum Charges|Charge Recovery|Consumes Maximum Charges/,
  /Mana Burn rate|Does not inflict Mana Burn/,
  /Recover Full Life at the end|Removes 80%|maximum Life as Chaos/,
  /Gain \(1-3\)|Skills Cost no Mana|Attack Speed during|Cast Speed during/,
  /Mana Cost of Skills|Last Breath|Removes \(.*\)% of Life when Used/,
  /Energy Shield Recharge|Rarity of Items found|Light Radius/,
  /Elemental Resistances during|Writhing Worms|Extra Chaos|Leeched as Life/,
  /Life loss from Damage|Consecrated Ground|Critical Strike Chance against/,
  /chance to Poison|do not deal extra Damage|Damage over Time Multiplier/,
  /Chaos Damage per Second|does not bypass Energy Shield|all but one Life/,
  /Regenerated as Energy Shield|Recharges 5 Charges|Enemies Ignited by you/,
  /Recover \(.*\)% of (Life|Mana|Energy Shield) when you Kill/,
  /Damage Taken from Hits is Leeched|avoid being Stunned|Regenerate 3% of Life/,
  /Reflected Damage|Physical Damage can Ignite|Malediction|additional Curse/,
  /spread to other Enemies|Expected Ignite Damage|Area of Effect during/,
  /additional Projectiles|Recover \(.*\)% of Life on use|Maximum Life taken as Chaos/,
  /Immunity to Freeze|Knocks Back|cause Enemies to Flee|Adds Knockback/,
  /more Melee Physical|Chance to Block|Endurance Charge on use|Petrified/,
  /Smoke Cloud|Immunity to Ignite|Removes all Burning|Unholy Might/,
  /Life Recovery from Flasks|Zealot's Oath|Eldritch Battery/,
  /Cannot gain Mana|Vaal Skills|Soul Gain Prevention|Loses all Charges/,
  /Gain Vaal Souls|chance to gain a Flask Charge|can apply (Cold|Lightning) Ailments/,
  /taken as Cold|Extra Cold|Avoid being (Chilled|Frozen)/,
  /Charges gained by Other Flasks|Gains no Charges|Shocks nearby Enemies/,
  /You are Shocked|Converted to Lightning|Effect of Shocks|Penetrates 6%/,
  /Adds \(.*\) to \(.*\) Lightning Damage|reduced Damage taken of each Element/,
  /Penetrates \(.*\)% Resistance|chance to Explode|Despair Curse Aura/,
  /Vulnerability Curse Aura|Divination Buff|Restores Ward/,
  /Life per Endurance Charge|Lose all Endurance|Endurance Charge per Second/,
  /Ward does not Break|less Ward|Exposure on nearby|Non-Damaging Ailments/,
  /Debilitate nearby|removed when Ward Breaks|Culling Strike/,
  /Gain 3 Rage|Inflicts Mana Burn|per Mana Burn|Melee Weapon Attacks have Culling/,
  /Blind Enemies|Effect of Blind|Withered Debuffs|Grasping Vine/,
  /Stun Threshold|Stun Duration|Splash Damage|Penetrates 1% Elemental/,
  /Cooldown Recovery Rate|Fire Damage taken from Hits|refresh Ignite/,
  /Cover Full Life Enemies in Ash/,
  /Elemental Damage with Melee Weapons|chance to Ignite with Melee|Damage with Ignite from Melee/,
];
export function unresolvedUniqueFlaskLines() {
  const out = [];
  for (const def of [...UNIQUE_FLASK_DEFS, ...UNIQUE_TINCTURE_DEFS]) {
    const lines = [...def.lines, ...(def.recoverLines || []),
      ...(def.craftedLines || [])];
    for (const line of lines)
      if (!CLAIMED.some(re => re.test(line))) out.push(`${def.id}: ${line}`);
  }
  return out;
}
