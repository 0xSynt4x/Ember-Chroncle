import {POB_ELDRITCH_FAMILIES} from '../data/pob-eldritch-data.mjs';
import {parseLine, rollRange} from './pob-mods.mjs';
import {SKILLS} from '../skills/skill-data.mjs';

export {POB_ELDRITCH_SOURCE} from '../data/pob-eldritch-data.mjs';

const sides = ['ember', 'ichor'];
const labels = {ember:'焚界者', ichor:'灭界者'};
const bossPrefix = 'While a Unique Enemy is in your Presence, ';
const pinnaclePrefix = 'While a Pinnacle Atlas Boss is in your Presence, ';
const conditions = {boss:'对首领', pinnacle:'对巅峰首领（地图 16 阶或裂隙 30 层）'};
const numberPattern = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;
const extraRules = new Map([
  ['Gain # Rage on Attack Hit', ['rageOnAttackHit', '攻击命中获得怒火']],
  ['#% increased Critical Strike Chance for Attacks', ['critChancePct', '攻击暴击几率提高', 'attack']],
  ['+#% to Critical Strike Multiplier for Attack Damage', ['critMulti', '攻击暴击伤害倍率', 'attack']],
  ['+#% to Critical Strike Multiplier for Spell Damage', ['critMulti', '法术暴击伤害倍率', 'spell']],
  ['Attacks have #% chance to cause Bleeding', ['bleedChance', '攻击造成流血几率', 'attack']],
  ['#% chance to Impale Enemies on Hit with Attacks', ['impaleChance', '攻击命中穿刺几率', 'attack']],
  ['#% increased Action Speed', ['actionSpeedPct', '行动速度']],
  ['#% increased Armour from Equipped Helmet and Gloves', ['helmetGlovesArmorPct', '已装备头盔与手套提供的护甲']],
  ['#% increased Evasion Rating from Equipped Helmet and Boots', ['helmetBootsEvasionPct', '已装备头盔与鞋靴提供的闪避值']],
  ['#% increased Maximum Energy Shield from Equipped Gloves and Boots', ['glovesBootsShieldPct', '已装备手套与鞋靴提供的最大能量护盾']],
  // Warcry-specific eldritch lines key by skill id and count
  // unconditionally (no live-buff gate, no leaking into other cries):
  // the engine cooldown pool reads warcryCooldownRecovery:<id> only
  // for that cry, exertWarcry reads exertedAttackDamage:<id> only
  // when that cry exerts the attack.
  ['Enduring Cry has #% increased Cooldown Recovery Rate', ['warcryCooldownRecovery:pob-enduring-cry', '坚决战吼冷却恢复速度']],
  ['Intimidating Cry has #% increased Cooldown Recovery Rate', ['warcryCooldownRecovery:pob-intimidating-cry', '威吓战吼冷却恢复速度']],
  ['Attacks Exerted by Ancestral Cry deal #% increased Damage', ['exertedAttackDamage:pob-ancestral-cry', '先祖战吼竭尽攻击伤害']],
  ['#% increased Elemental Weakness Curse Effect', ['frailtyCurseEffectPct', '元素要害诅咒效果']],
  ['#% increased Temporal Chains Curse Effect', ['chainsCurseEffectPct', '时空锁链诅咒效果']],
  ['#% increased Despair Curse Effect', ['abyssCurseEffectPct', '绝望诅咒效果']],
  ['#% increased Flammability Curse Effect', ['FlammabilityCurseEffectPct', '易燃诅咒效果']],
  ['#% increased Frostbite Curse Effect', ['FrostbiteCurseEffectPct', '冻伤诅咒效果']],
  ['#% increased Conductivity Curse Effect', ['ConductivityCurseEffectPct', '导电诅咒效果']],
  ['#% increased Enfeeble Curse Effect', ['EnfeebleCurseEffectPct', '衰弱诅咒效果']],
  ['#% increased Punishment Curse Effect', ['PunishmentCurseEffectPct', '惩罚诅咒效果']],
  ['#% increased Vulnerability Curse Effect', ['VulnerabilityCurseEffectPct', '脆弱诅咒效果']],
  ['Determination has #% increased Aura Effect', ['fortAuraEffectPct', '铁城（坚定）光环效果']],
  ['Grace has #% increased Aura Effect', ['mistAuraEffectPct', '雾行（优雅）光环效果']],
  ['Purity of Elements has #% increased Aura Effect', ['pureAuraEffectPct', '净界（元素净化）光环效果']],
  ['Malevolence has #% increased Aura Effect', ['witherAuraEffectPct', '暮蚀（怨毒）光环效果']],
  ['+# to Accuracy Rating per Frenzy Charge', ['accuracy', '每颗狂怒球增加命中值', 'frenzy']],
  ['#% increased Mana Regeneration Rate per Power Charge', ['manaRegenPct', '每颗暴击球增加魔力回复速度', 'power']],
  ['Regenerate #% of Life per second per Endurance Charge', ['lifeRegenPct', '每颗耐力球每秒回复最大生命', 'endurance']],
]);
const attributes = [['Strength', '力量'], ['Dexterity', '敏捷'], ['Intelligence', '智慧']];
for (const [key, label] of attributes) {
  extraRules.set(`#% increased Damage per 100 ${key}`, [`damagePer100${key}`, `每 100 点${label}提高伤害`]);
}

export function applyEldritchAttributes(result) {
  for (const [attribute] of attributes) {
    const value = result[attribute.toLowerCase()];
    const increase = result[`damagePer100${attribute}`];
    if (increase) result.damagePct += increase * Math.floor(value / 100);
    const step = result[`lessDamageTaken${attribute}Step`];
    if (step) result.lessDamageTaken = Math.min(1, Math.floor(value / step) / 100);
  }
}

const defenceSources = [
  ['helmetGlovesArmorPct', 'armor', ['helmet', 'gloves']],
  ['helmetBootsEvasionPct', 'evasionRating', ['helmet', 'boots']],
  ['glovesBootsShieldPct', 'energyShield', ['gloves', 'boots']],
];

export function applyEldritchDefences(result, s, gearStats) {
  for (const [modifier, defence, slots] of defenceSources) {
    if (!result[modifier]) continue;
    for (const slot of slots) {
      const item = s.equipment[slot];
      if (!item) continue;
      const value = gearStats(item, s).global[defence] || 0;
      result[defence] += value * result[modifier];
    }
  }
}

for (const [type, label] of [['Frenzy','狂怒'], ['Power','暴击'], ['Endurance','耐力']]) {
  extraRules.set(`#% increased Damage per ${type} Charge`, ['damagePct', `每颗${label}球增加伤害`, type.toLowerCase()]);
}

function effectFor(text, group, ranges) {
  const flasks = text.match(/^Flasks gain (a Charge|(\d+) Charges) every 3 seconds$/);
  if (flasks) {
    const amount = Number(flasks[2] ?? 1);
    ranges.push({min:amount, max:amount, step:1});
    return {stats:['lifeFlaskChargesPer3s','manaFlaskChargesPer3s'], label:'生命和魔力药剂每 3 秒获得充能', scale:1};
  }
  // A fixed divisor is part of the rule, not a second rolled value.
  const reduction = text.match(/^1% less Damage Taken per (\d+) (Strength|Dexterity|Intelligence)$/);
  if (reduction) {
    const [, divisor, attribute] = reduction;
    const label = attributes.find(([key]) => key === attribute)[1];
    ranges.push({min:Number(divisor), max:Number(divisor), step:1});
    return {stats:[`lessDamageTaken${attribute}Step`], label, scale:1, perAttribute:true};
  }
  const parsed = parseLine(text, group, ranges);
  if (parsed.scope === 'global') return parsed;
  const pattern = text.replace(/\([\d.]+-[\d.]+\)|[\d.]+/, '#');
  const rule = extraRules.get(pattern);
  if (rule && pattern.includes(' per 100 ')) ranges.pop();
  if (!rule || ranges.length !== 1) return;
  const [stat, label, requirement] = rule;
  return {stats:[stat], label, requirement, scale:pattern.includes('%') ? 100 : 1};
}

const definitions = new Map();
const pools = new Map();
for (const [slot, side, group, tiers] of POB_ELDRITCH_FAMILIES) {
  // Aggravated Bleeding is a 3.25 mechanic (user decision 2026-12-29:
  // clean residual sources); its eldritch families never roll.
  if (/AggravateBleed/.test(group)) continue;
  if (!tiers.some(([, , weight]) => weight > 0)) continue;
  // Positive weight controls the pool. All siblings remain valid conflict outcomes.
  for (const [index, [id, text, weight]] of tiers.entries()) {
    const presence = text.startsWith(pinnaclePrefix) ? 'pinnacle' : text.startsWith(bossPrefix) ? 'boss' : '';
    const line = presence ? text.slice(text.indexOf(', ') + 2) : text;
    const ranges = [];
    const effect = effectFor(line, group, ranges);
    const def = {slot, side, id, group, rank:index + 1, ranges, presence, weight, effect, tiers, text, line};
    definitions.set(id, def);
    if (!weight) continue;
    const key = `${slot}/${side}/${def.rank}`;
    if (!pools.has(key)) pools.set(key, []);
    pools.get(key).push(def);
  }
}

export function eldritchPool(slot, side, rank) {
  return pools.get(`${slot}/${side}/${rank}`) ?? [];
}

export function hasEldritch(item) {
  return Boolean(item.eldritch?.ember || item.eldritch?.ichor);
}

// Existing leech and Rage can outlast the boss whose presence enabled the modifier.
function gloveStats(s, side) {
  const gloves = s.equipment?.gloves;
  if (!gloves || gloves.corruptionMods?.length) return [];
  return definitions.get(gloves.eldritch?.[side]?.id)?.effect?.stats ?? [];
}

export function hasEldritchLifeLeech(s) {
  return gloveStats(s, 'ichor').some(key => key.endsWith('LifeLeech'));
}

export function hasEldritchRage(s) {
  return gloveStats(s, 'ember').includes('rageOnAttackHit');
}

export function eldritchRank(item, side) {
  return definitions.get(item.eldritch?.[side]?.id)?.rank ?? 0;
}

function instantiate(def, rng) {
  return {id:def.id, rolls:def.ranges.map(range => rollRange(range, rng))};
}

export function rollEldritch(item, side, rank, rng) {
  const pool = eldritchPool(item.slot, side, rank);
  let target = rng() * pool.reduce((total, def) => total + def.weight, 0);
  for (const def of pool) {
    target -= def.weight;
    if (target < 0) return instantiate(def, rng);
  }
  throw Error('该部位没有可用的异能词缀。');
}

export function rerollEldritchValues(item, rng) {
  for (const side of sides) {
    const mod = item.eldritch[side];
    if (mod) item.eldritch[side] = instantiate(definitions.get(mod.id), rng);
  }
}

export function conflictEldritch(item, rng) {
  const ember = eldritchRank(item, 'ember');
  const ichor = eldritchRank(item, 'ichor');
  const up = ember === 6 ? 'ichor' : ichor === 6 || rng() < .5 ? 'ember' : 'ichor';
  for (const side of sides) {
    const def = definitions.get(item.eldritch[side].id);
    const rank = def.rank + (up === side ? 1 : -1);
    if (!rank) delete item.eldritch[side];
    else item.eldritch[side] = instantiate(definitions.get(def.tiers[rank - 1][0]), rng);
  }
}

function multiplier({presence, effect}, s, isAttack) {
  if (presence && !s?.enemy?.isBoss) return 0;
  if (presence === 'pinnacle' && s.activeMap?.item?.tier !== 16 && s.riftTier !== 30) return 0;
  const condition = effect.requirement;
  if (!condition) return 1;
  if (condition === 'attack') return isAttack ? 1 : 0;
  if (condition === 'spell') {
    const tags = SKILLS.find(skill => skill.id === s?.skillId)?.tags;
    return tags?.includes('法术') && !tags.includes('召唤') ? 1 : 0;
  }
  return s?.charges?.enabled ? s.charges.stacks[condition].length : 0;
}

export function eldritchStats(item, s, isAttack) {
  const stats = {};
  for (const side of sides) {
    const mod = item.eldritch?.[side];
    if (!mod) continue;
    const def = definitions.get(mod.id);
    if (!def.effect) continue;
    const count = multiplier(def, s, isAttack);
    if (!count) continue;
    const {stats:keys, scale, pair} = def.effect;
    keys.forEach((key, index) => {
      // Eldritch rage-on-hit is its own source in 3.19 with a hidden
      // cooldown by presence tier (0.7/0.6/0.4s), independent of
      // Crave the Slaughter's 0.3s.
      if (key === 'rageOnAttackHit') {
        stats.rageOnAttackHitEldritch = (stats.rageOnAttackHitEldritch || 0) +
          mod.rolls[pair ? index : 0] * count / scale;
        stats.rageEldritchCooldown = def.presence === 'pinnacle' ? .4
          : def.presence === 'boss' ? .6 : .7;
        return;
      }
      stats[key] = (stats[key] || 0) + mod.rolls[pair ? index : 0] * count / scale;
    });
  }
  return stats;
}

function rolledText({effect, line}, rolls) {
  if (!effect) {
    let index = 0;
    return `${line.replace(numberPattern, () => rolls[index++])}（未结算）`;
  }
  if (effect.perAttribute) return `每 ${rolls[0]} 点${effect.label}使承受的伤害额外降低 1%`;
  const value = effect.pair ? rolls.join('–') : `+${rolls[0]}${effect.scale === 100 ? '%' : ''}`;
  return `${effect.label} ${value}`;
}

export function eldritchDetails(item) {
  const lines = [];
  for (const side of sides) {
    const mod = item.eldritch?.[side];
    if (!mod) continue;
    const def = definitions.get(mod.id);
    const {rank, presence, effect} = def;
    const condition = presence ? `${conditions[presence]} · ` : '';
    const text = `${labels[side]} ${rank} 阶 · ${condition}${rolledText(def, mod.rolls)}`;
    const name = effect ? def.text : `${def.text} · 仅供展示，可重掷数值和升降阶。`;
    lines.push({type:'异能', text, name});
  }
  return lines;
}

export function eldritchLines(item) {
  return eldritchDetails(item).map(line => line.text);
}

export function validateEldritch(item) {
  const data = item.eldritch;
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw Error('异能基底词缀无效。');
  for (const [side, mod] of Object.entries(data)) {
    const def = definitions.get(mod?.id);
    if (!def || side !== def.side || item.slot !== def.slot || item.rarity === 'unique' ||
        Object.keys(mod).length !== 2 || !Array.isArray(mod.rolls) || mod.rolls.length !== def.ranges.length) {
      throw Error('异能词缀的来源、部位或势力无效。');
    }
    for (const [i, {min, max, step}] of def.ranges.entries()) {
      const value = mod.rolls[i];
      const scale = Math.round(1 / step);
      if (!Number.isFinite(value) || value < min || value > max || value !== Math.round(value * scale) / scale) {
        throw Error('异能词缀数值与阶级不符。');
      }
    }
  }
}
