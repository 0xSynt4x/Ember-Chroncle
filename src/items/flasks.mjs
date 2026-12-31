import {englishNameZh} from './equipment-text.mjs';
import {affixLabelFrom} from '../core/util.mjs';
// Flask system: 5 slots, PoE-style bases and affixes, auto-use modes.
// Base table is the modern PoB v2.67.2 Data/Bases/flask.lua table
// (life/mana/hybrid level tiers, utility buffs, Iron/Ward flask,
// Corundum). The Quicksilver movement-speed base is not implemented
// (user decision), so Rotgut does not exist either.
const LIFE_TIERS = [
  // id suffix, name prefix, req level, life recovered, duration, charges used, charges max
  ['small', '小型', 1, 70, 3, 7, 21],
  ['medium', '中型', 3, 150, 3.5, 8, 28],
  ['large', '大型', 6, 250, 3.5, 9, 30],
  ['greater', '强效', 12, 360, 3.5, 10, 32],
  ['grand', '宏伟', 18, 640, 3, 10, 25],
  ['giant', '巨型', 24, 830, 4, 10, 30],
  ['colossal', '巨像', 30, 1000, 3.5, 10, 32],
  ['sacred', '神圣', 36, 1200, 3, 10, 25],
  ['hallowed', '崇高', 42, 1990, 4, 10, 30],
  ['sanctified', '圣化', 50, 1460, 1.5, 15, 30],
  ['divine', '圣光', 60, 2400, 3.5, 15, 45],
  ['eternal', '永恒', 65, 2080, 2, 15, 45],
];
const MANA_TIERS = [
  ['small', '小型', 1, 50, 3, 6, 24],
  ['medium', '中型', 3, 70, 3.5, 7, 30],
  ['large', '大型', 6, 90, 4, 8, 35],
  ['greater', '强效', 12, 120, 4, 9, 36],
  ['grand', '宏伟', 18, 170, 4.5, 7, 30],
  ['giant', '巨型', 24, 250, 5, 8, 36],
  ['colossal', '巨像', 30, 350, 5, 8, 38],
  ['sacred', '神圣', 36, 480, 5.5, 7, 35],
  ['hallowed', '崇高', 42, 700, 6, 6, 30],
  ['sanctified', '圣化', 50, 1100, 6.5, 7, 35],
  ['divine', '圣光', 60, 1400, 5, 8, 42],
  ['eternal', '永恒', 65, 1800, 7, 8, 42],
];
const HYBRID_TIERS = [
  // suffix, prefix, req, life, mana, duration, charges used, charges max
  ['small', '小型', 10, 100, 70, 5, 20, 40],
  ['medium', '中型', 20, 230, 100, 5, 20, 40],
  ['large', '大型', 30, 510, 140, 5, 20, 40],
  ['colossal', '巨像', 40, 690, 200, 5, 20, 40],
  ['sacred', '神圣', 50, 1440, 400, 5, 20, 40],
  ['hallowed', '崇高', 60, 1740, 480, 5, 20, 40],
];
const tierBases = (kind, tiers, color, label) => tiers.map(
  ([suffix, prefix, reqLevel, amount, duration, chargesUse, chargesMax]) => ({
    id: `${kind}-${suffix}`, name: `${prefix}${label}`, kind, color, reqLevel,
    duration, chargesUse, chargesMax,
    ...(kind === 'life' ? {life: amount} : {mana: amount}),
  }));
export const FLASK_BASES = [
  ...tierBases('life', LIFE_TIERS, '#e05252', '生命药剂'),
  ...tierBases('mana', MANA_TIERS, '#4a7fd4', '魔力药剂'),
  ...HYBRID_TIERS.map(([suffix, prefix, reqLevel, life, mana, duration, chargesUse, chargesMax]) => ({
    id: `hybrid-${suffix}`, name: `${prefix}混合药剂`, kind: 'hybrid',
    color: '#f0f0f0', reqLevel, life, mana, duration, chargesUse, chargesMax,
  })),
  // Utility buffs are the modern PoB buff lines. Implicit on-use
  // effects (taunt / chilled ground / smoke cloud / consecrated
  // ground / restore Ward) ride along as implicitOnUse.
  {id:'diamond',name:'钻石药剂',kind:'utility',color:'#bfe8f0',reqLevel:27,chargesMax:40,chargesUse:20,duration:6,stats:{critChancePct:1}},
  {id:'ruby',name:'红玉药剂',kind:'utility',color:'#e05252',reqLevel:18,chargesMax:50,chargesUse:20,duration:8,stats:{fireResistance:.4,maxFireResistance:.05}},
  {id:'sapphire',name:'蓝玉药剂',kind:'utility',color:'#4a7fd4',reqLevel:18,chargesMax:50,chargesUse:20,duration:8,stats:{coldResistance:.4,maxColdResistance:.05}},
  {id:'topaz',name:'黄玉药剂',kind:'utility',color:'#e8c84a',reqLevel:18,chargesMax:50,chargesUse:20,duration:8,stats:{lightningResistance:.4,maxLightningResistance:.05}},
  {id:'granite',name:'花岗岩药剂',kind:'utility',color:'#c9a86a',reqLevel:27,chargesMax:60,chargesUse:30,duration:6,stats:{armor:1500}},
  {id:'amethyst',name:'紫晶药剂',kind:'utility',color:'#f0f0f0',reqLevel:18,chargesMax:65,chargesUse:35,duration:6.5,stats:{chaosResistance:.35}},
  {id:'quartz',name:'石英药剂',kind:'utility',color:'#d8d8e8',reqLevel:27,chargesMax:60,chargesUse:30,duration:6,stats:{suppression:.1,phasing:1}},
  {id:'jade',name:'翠玉药剂',kind:'utility',color:'#4caf6d',reqLevel:27,chargesMax:60,chargesUse:30,duration:6,stats:{evasionRating:1500}},
  {id:'basalt',name:'玄武岩药剂',kind:'utility',color:'#7a6a55',reqLevel:27,chargesMax:60,chargesUse:40,duration:8,stats:{armorMorePct:.2},implicitOnUse:'taunt'},
  {id:'aquamarine',name:'海蓝宝石药剂',kind:'utility',color:'#5fd4c8',reqLevel:27,chargesMax:50,chargesUse:20,duration:8,stats:{freezeDurationTakenPct:-.6},implicitOnUse:'chilledGround'},
  {id:'stibnite',name:'黑曜石药剂',kind:'utility',color:'#8a8f98',reqLevel:27,chargesMax:60,chargesUse:40,duration:8,stats:{evasionMorePct:.2},implicitOnUse:'smokeCloud'},
  {id:'sulphur',name:'硫磺药剂',kind:'utility',color:'#e8a83a',reqLevel:27,chargesMax:60,chargesUse:40,duration:8,stats:{damagePct:.4},implicitOnUse:'consecratedGround'},
  {id:'silver',name:'银瓶药剂',kind:'utility',color:'#c0c8d0',reqLevel:27,chargesMax:60,chargesUse:40,duration:6,stats:{onslaughtFlask:1}},
  {id:'bismuth',name:'铋瓶药剂',kind:'utility',color:'#d48ab0',reqLevel:8,chargesMax:40,chargesUse:15,duration:8.5,stats:{fireResistance:.35,coldResistance:.35,lightningResistance:.35}},
  {id:'gold',name:'金瓶药剂',kind:'utility',color:'#f0c040',reqLevel:27,chargesMax:80,chargesUse:60,duration:5,stats:{itemRarity:.3}},
  {id:'corundum',name:'刚玉药剂',kind:'utility',color:'#a86a8a',reqLevel:27,chargesMax:50,chargesUse:20,duration:7.5,stats:{stunThresholdPct:.3,corundumStunImmuneAfterStun:1}},
  {id:'iron',name:'铁瓶药剂',kind:'utility',color:'#9aa4ae',reqLevel:27,chargesMax:60,chargesUse:40,duration:4,stats:{ward:200},implicitOnUse:'restoreWard'},
];
export const flaskBase = id => FLASK_BASES.find(b => b.id === id);
const PREFIXES=[
 {id:'ample',name:'充沛的',stat:'chargesMaxPct',min:.2,max:.4,label:v=>`充能上限 +${Math.round(v*100)}%`},
 {id:'perpetual',name:'永恒的',stat:'chargeGainPct',min:.2,max:.4,label:v=>`充能获取 +${Math.round(v*100)}%`},
 {id:'chemists',name:'炼金师的',stat:'durationPct',min:.15,max:.3,label:v=>`持续时间 +${Math.round(v*100)}%`},
 {id:'experimenters',name:'实验者的',stat:'recoveryPct',min:.2,max:.4,label:v=>`回复量 +${Math.round(v*100)}%`},
 {id:'alchemists',name:'药剂师的',stat:'effectPct',min:.15,max:.25,label:v=>`效果 +${Math.round(v*100)}%`},
 {id:'masons',name:'石匠的',stat:'chargesUsePct',min:-.3,max:-.15,label:v=>`充能消耗 ${Math.round(v*100)}%`},
 {id:'flagellants',name:'鞭笞者的',stat:'chargeOnHit',min:1,max:2,label:v=>`被击中时获得 ${Math.round(v)} 点充能`},
];
const SUFFIXES=[
 {id:'staunching',name:'止血',stat:'bleedImmune',min:1,max:1,label:()=>'免疫流血'},
 {id:'dousing',name:'灭火',stat:'igniteImmune',min:1,max:1,label:()=>'免疫点燃'},
 {id:'grounding',name:'接地',stat:'shockImmune',min:1,max:1,label:()=>'免疫感电'},
 {id:'heat',name:'御寒',stat:'freezeImmune',min:1,max:1,label:()=>'免疫冰冻与冰缓'},
 {id:'curing',name:'解毒',stat:'poisonImmune',min:1,max:1,label:()=>'免疫中毒'},
 {id:'warding',name:'守护',stat:'curseImmune',min:1,max:1,label:()=>'免疫诅咒'},
 {id:'adrenaline',name:'肾上腺素',stat:'movementSpeed',min:.08,max:.15,label:v=>`移动速度 +${Math.round(v*100)}%`},
 {id:'finesse',name:'灵巧',stat:'attackSpeed',min:.05,max:.1,label:v=>`攻击速度 +${Math.round(v*100)}%`},
 {id:'celerity',name:'迅捷',stat:'castSpeed',min:.05,max:.1,label:v=>`施法速度 +${Math.round(v*100)}%`},
 {id:'reflexes',name:'反射',stat:'evasionRatingPct',min:.15,max:.3,label:v=>`闪避值 +${Math.round(v*100)}%`},
 {id:'iron-skin',name:'铁肤',stat:'armorPct',min:.15,max:.3,label:v=>`护甲 +${Math.round(v*100)}%`},
 {id:'warding-fire',name:'防火',stat:'fireResistance',min:.15,max:.25,label:v=>`火焰抗性 +${Math.round(v*100)}%`},
 {id:'warding-cold',name:'防寒',stat:'coldResistance',min:.15,max:.25,label:v=>`冰霜抗性 +${Math.round(v*100)}%`},
 {id:'warding-lightning',name:'防雷',stat:'lightningResistance',min:.15,max:.25,label:v=>`闪电抗性 +${Math.round(v*100)}%`},
 {id:'warding-chaos',name:'防蚀',stat:'chaosResistance',min:.1,max:.2,label:v=>`混沌抗性 +${Math.round(v*100)}%`},
 {id:'surgeons',name:'外科医生',stat:'critChancePct',min:.1,max:.2,label:v=>`暴击率 +${Math.round(v*100)}%`},
 {id:'gluttony',name:'暴食',stat:'regen',min:20,max:50,label:v=>`每秒回复 ${Math.round(v)} 生命`},
 {id:'stanching-stun',name:'镇定',stat:'stunAvoidance',min:.2,max:.4,label:v=>`避免眩晕几率 +${Math.round(v*100)}%`},
];
// Self-modifying totals from affixes plus the unique flask's own
// charge/duration/recovery modifiers (item.uniqueMods, parsed at roll
// time in unique-flasks.mjs). All fractions are additive pools except
// durationLessPct, which is a separate "less" multiplier.
export function flaskSelfMods(flask) {
  const out = {chargesMaxPct:0, chargeGainPct:0, durationPct:0,
    recoveryPct:0, effectPct:0, chargesUsePct:0, chargeOnHit:0,
    durationLessPct:0, recoveryRatePct:0, maxChargesFlat:0,
    chargeRecoveryPct:0, instant:false, consumeMaxCharges:false};
  for (const a of flask.affixes || []) {
    if (a.stat in out && typeof out[a.stat] === 'number') out[a.stat] += a.value;
  }
  const unique = flask.uniqueMods || {};
  for (const key of Object.keys(out)) {
    if (typeof out[key] === 'number' && unique[key]) out[key] += unique[key];
    else if (unique[key]) out[key] = unique[key];
  }
  return out;
}
// Pick a recovery tier for a drop: tiers at or below the area level,
// weighted toward the highest eligible tier (original flask drops
// favour the current tier but lower tiers still appear).
function pickTier(random, kind, level) {
  const tiers = FLASK_BASES.filter(b => b.kind === kind && b.droppable !== false
    && b.reqLevel <= level);
  if (!tiers.length) return null;
  const weights = tiers.map((_, i) => (i + 1) * (i + 1));
  let roll = random() * weights.reduce((sum, w) => sum + w, 0);
  return tiers.find((_, i) => (roll -= weights[i]) < 0) || tiers.at(-1);
}
export function generateFlask(random, level, id) {
  const entries = [pickTier(random, 'life', level), pickTier(random, 'mana', level)];
  const hybrid = pickTier(random, 'hybrid', level);
  if (hybrid) entries.push(hybrid);
  for (const base of FLASK_BASES)
    if (base.kind === 'utility' && base.reqLevel <= level) entries.push(base);
  const base = entries[Math.floor(random() * entries.length)];
  const rarity = random() < .45 ? 'magic' : 'normal';
  const affixes = rarity === 'magic' ? rollMagicAffixes(random) : [];
  const name = flaskName({baseId: base.id, affixes});
  // The id must come from the caller's seeded random stream alone: a
  // module-level counter made identical online/offline simulations in the
  // same process produce different flask ids.
  return {id: id || 'flask-' + Math.floor(random() * 1e9), baseId: base.id,
    name, level, rarity, quality: 0, affixes};
}
export const flaskAffixLabel = affix => affixLabelFrom([...PREFIXES, ...SUFFIXES], affix);
export function flaskChargesMax(flask) {
  const base = flaskBase(flask.baseId);
  const self = flaskSelfMods(flask);
  return Math.max(1, Math.round(
    (base.chargesMax + self.maxChargesFlat) * (1 + self.chargesMaxPct)
    * (1 + flask.quality / 100)));
}
export function flaskChargesUse(flask, stats = {}) {
  const base = flaskBase(flask.baseId);
  const self = flaskSelfMods(flask);
  // Soul Ripper consumes its maximum charges (reduced-charge-use
  // modifiers still apply, and souls gained equal charges consumed).
  const amount = self.consumeMaxCharges ? flaskChargesMax(flask)
    : base.chargesUse * (1 + self.chargesUsePct);
  return Math.max(1, Math.round(amount * (1 - (stats.flaskChargeUsePct || 0))));
}
export function flaskDuration(flask, stats = {}) {
  const base = flaskBase(flask.baseId);
  const self = flaskSelfMods(flask);
  return Math.max(.1, base.duration * Math.max(0, 1 + self.durationPct)
    * (1 - self.durationLessPct) * (1 + (stats.flaskDurationPct || 0)));
}
export function flaskEffectScale(flask, stats = {}) {
  const self = flaskSelfMods(flask);
  return (1 + self.effectPct) * (1 + (stats.flaskEffectPct || 0))
    * (1 + flask.quality / 100);
}
// Recovery settlement for a life/mana/hybrid flask (PoB
// calcFlaskRecovery): duration modifiers scale the total and the
// time; recovery-rate modifiers compress the same total into less
// time. Instant flasks recover the whole amount at once.
export function flaskRecovery(flask, stats = {}) {
  const base = flaskBase(flask.baseId);
  const self = flaskSelfMods(flask);
  const durationMod = Math.max(0, 1 + self.durationPct)
    * (1 - self.durationLessPct) * (1 + (stats.flaskDurationPct || 0));
  const lifeSpeed = Math.max(.1, (1 + self.recoveryRatePct)
    * (1 + (stats.flaskLifeRecoveryRatePct || 0))
    * (1 + (stats.flaskRecoveryRatePct || 0)));
  const manaSpeed = Math.max(.1, (1 + self.recoveryRatePct)
    * (1 + (stats.flaskManaRecoveryRatePct || 0))
    * (1 + (stats.flaskRecoveryRatePct || 0)));
  const amountMod = (1 + self.recoveryPct) * (1 + flask.quality / 100)
    * durationMod;
  // Supreme Decadence (The Burden of Truth): 30% less life recovery
  // from flasks; the same recovery also applies to energy shield
  // (settled in survival tickFlaskRecovery / engine instant path).
  const lifeTotal = (base.life || 0) * amountMod * (1 + (stats.flaskPct || 0))
    * (1 + (stats.flaskLifeRecoveryPct || 0))
    * (stats.supremeDecadence ? .7 : 1);
  const manaTotal = (base.mana || 0) * amountMod
    * (1 + (stats.flaskManaRecoveryPct || 0));
  const duration = Math.max(.1, base.duration * durationMod);
  return {
    instant: Boolean(self.instant),
    duration,
    lifeTotal, manaTotal,
    lifeRate: lifeTotal * lifeSpeed / duration,
    manaRate: manaTotal * manaSpeed / duration,
    lifeDuration: duration / lifeSpeed,
    manaDuration: duration / manaSpeed,
  };
}
// Any flask effect currently on the player: life flask recovery, mana
// flask recovery, or an active utility/hybrid flask slot. Tinctures are
// not flasks for this purpose.
export function anyFlaskEffectActive(s) {
  return s.flaskHealing > 0 || s.manaFlask?.remaining > 0 ||
    (s.flasks || []).some(slot => slot?.flask && slot.flask.kind !== 'tincture'
      && slot.activeUntil > s.elapsed);
}
// Stat bonuses from currently active utility flasks (base buff plus
// magic suffixes). Unique flask during-effect lines settle separately
// in unique-flasks.mjs (activeUniqueFlaskStats); a unique with
// Implicits: 0 does not grant its base buff.
export function activeFlaskStats(s, stats = {}) {
  const out = {};
  // Same-base utility effects do not stack (original): per baseId the
  // strongest effect scale wins for the base buff and magic suffixes.
  const byBase = new Map();
  for (const slot of s.flasks || []) {
    if (!slot?.flask || slot.flask.kind === 'tincture'
      || slot.activeUntil <= s.elapsed) continue;
    const scale = flaskEffectScale(slot.flask, stats);
    const prev = byBase.get(slot.flask.baseId);
    if (!prev || scale > prev.scale) byBase.set(slot.flask.baseId, {slot, scale});
  }
  for (const {slot, scale} of byBase.values()) {
    const base = flaskBase(slot.flask.baseId);
    // Ground created on use is permanent for the flask effect's
    // duration (ground permanence decision); applyGroundStats reads
    // these standing flags instead of waiting for the use trigger.
    if (base?.implicitOnUse === 'consecratedGround') out.consecratedFlaskGround = 1;
    if (base?.implicitOnUse === 'chilledGround') out.chilledFlaskGround = 1;
    if (!(slot.flask.rarity === 'unique' && slot.flask.baseBuff === false))
      for (const [k, v] of Object.entries(base?.stats || {}))
        out[k] = (out[k] || 0) + v * scale;
    for (const a of slot.flask.affixes) {
      if (['chargesMaxPct', 'chargeGainPct', 'durationPct', 'recoveryPct',
        'effectPct', 'chargesUsePct', 'chargeOnHit'].includes(a.stat)) continue;
      out[a.stat] = (out[a.stat] || 0) + a.value;
    }
  }
  return out;
}
export function newFlaskSlots() {
  return Array.from({length: 5}, () => ({flask: null, charges: 0,
    activeUntil: 0, mode: 'full', threshold: 40}));
}
// 每瓶独立的自动饮用逻辑：按生命/魔力百分比、充能满、效果结束，或关闭。
export const FLASK_MODES = [
  {id: 'life', name: '生命低于', icon: 'heart'},
  {id: 'mana', name: '魔力低于', icon: 'bolt'},
  {id: 'full', name: '充能满', icon: 'spark'},
  {id: 'end', name: '效果结束', icon: 'clock'},
  {id: 'off', name: '不自动喝', icon: 'close'},
];
export const flaskModeName = (mode, threshold) => mode === 'life' ? `生命低于 ${threshold}% 自动喝`
  : mode === 'mana' ? `魔力低于 ${threshold}% 自动喝`
  : mode === 'full' ? '充能满自动喝' : mode === 'end' ? '效果结束自动喝' : '不自动喝';
export function defaultFlaskConfig(flask) {
  const kind = flaskBase(flask.baseId)?.kind;
  if (kind === 'life' || kind === 'hybrid') return {mode: 'life', threshold: 40};
  if (kind === 'mana') return {mode: 'mana', threshold: 40};
  return {mode: 'full', threshold: 40};
}
// hpPct/manaPct 为 0..1；active 表示本瓶效果（或同类回复）还在持续。
export function flaskShouldDrink(slot, {hpPct, manaPct, active}, stats = {}) {
  if (!slot?.flask || active) return false;
  const use = flaskChargesUse(slot.flask, stats);
  if (slot.charges < use) return false;
  const threshold = Math.min(95, Math.max(5, slot.threshold ?? 40));
  switch (slot.mode) {
    case 'life': return hpPct * 100 < threshold;
    case 'mana': return manaPct * 100 < threshold;
    case 'full': return slot.charges >= flaskChargesMax(slot.flask);
    case 'end': return true;
    default: return false;
  }
}
export function flaskName(flask) {
  if (flask.rarity === 'unique' && flask.name) return englishNameZh(flask.name);
  const base = flaskBase(flask.baseId);
  const pre = flask.affixes.find(a => PREFIXES.some(d => d.id === a.id));
  const suf = flask.affixes.find(a => SUFFIXES.some(d => d.id === a.id));
  return (pre ? pre.name : '') + base.name + (suf ? ' · ' + suf.name : '');
}
function rollAffix(random, pool, excludeIds) {
  const options = pool.filter(d => !excludeIds.includes(d.id));
  const def = options[Math.floor(random() * options.length)];
  return {id: def.id, name: def.name, stat: def.stat,
    value: def.min + random() * (def.max - def.min)};
}
function rollMagicAffixes(random) {
  const affixes = [];
  // Original: magic flask gets 1 prefix and/or 1 suffix (1-2 mods).
  const firstPrefix = random() < .5;
  affixes.push(rollAffix(random, firstPrefix ? PREFIXES : SUFFIXES, []));
  if (random() < .7) affixes.push(rollAffix(random, firstPrefix ? SUFFIXES : PREFIXES, []));
  return affixes;
}
// Currency crafting on a flask. Returns error string or null on success.
// transmute normal->magic, alteration reroll magic, augment add missing
// side, scour -> normal, bauble quality +1 (cap 20). Unique flasks can
// only take quality (original: no scouring/transmuting a unique).
export function craftFlask(flask, currencyId, random) {
  if (flask.rarity === 'unique' && currencyId !== 'bauble')
    return '传奇药剂只能用玻璃弹珠提高品质。';
  if (currencyId === 'transmute') {
    if (flask.rarity !== 'normal') return '蜕变石只能用于普通药剂。';
    flask.rarity = 'magic'; flask.affixes = rollMagicAffixes(random);
  } else if (currencyId === 'alteration') {
    if (flask.rarity !== 'magic') return '改造石只能用于魔法药剂。';
    flask.affixes = rollMagicAffixes(random);
  } else if (currencyId === 'augment') {
    if (flask.rarity !== 'magic') return '增幅石只能用于魔法药剂。';
    if (flask.affixes.length >= 2) return '这瓶药剂已有两条词缀。';
    const hasPrefix = flask.affixes.some(a => PREFIXES.some(d => d.id === a.id));
    flask.affixes.push(rollAffix(random, hasPrefix ? SUFFIXES : PREFIXES, flask.affixes.map(a => a.id)));
  } else if (currencyId === 'scour') {
    if (flask.rarity === 'normal') return '这瓶药剂已经是普通的了。';
    flask.rarity = 'normal'; flask.affixes = [];
  } else if (currencyId === 'bauble') {
    if (flask.quality >= 20) return '药剂品质已满。';
    flask.quality++;
  } else return '这种通货不能用于药剂。';
  flask.name = flaskName(flask);
  return null;
}
export const FLASK_CRAFT_CURRENCIES = ['transmute', 'alteration', 'augment', 'scour', 'bauble'];
