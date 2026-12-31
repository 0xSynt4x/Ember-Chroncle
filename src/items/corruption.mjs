import {random} from '../core/systems.mjs';
import {socketRules, syncUniqueSockets} from './unique-sockets.mjs';
import {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_EXTRA} from './item-bases.mjs';
import {POB_BASE_TAG_IDS, POB_UNIQUE_BASE_TAG_IDS, POB_BASE_TAGS} from '../data/pob-mod-data.mjs';
import {equipmentLine, rollRange} from './pob-mods.mjs';
import {translatedModText, officialModLine} from './equipment-text.mjs';
import {POB_CORRUPTION_ROWS, POB_CORRUPTION_WEIGHTS} from '../data/pob-corruption-data.mjs';
import {spendCurrency} from './currency-wallet.mjs';
export {POB_CORRUPTION_SOURCE} from '../data/pob-corruption-data.mjs';

const numberPattern = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;
// Corruption lines the generic equipment parser does not cover but whose
// stat channel already exists and is consumed downstream. Pattern keys use
// '#' for every number, like equipmentLine. Value: [label, ...stats] plus
// optional {constant} / {sign} / {fixed:{stat:value}} overrides; the scale
// is 100 for '%' lines, 1 otherwise, unless the entry sets it.
const extraRules = new Map([
  ['#% Chance to Block Attack Damage', ['攻击格挡', 'block']],
  ['+#% to maximum Chance to Block Attack Damage', ['攻击格挡上限', 'maxBlock']],
  ['+#% Chance to Block', ['格挡率', 'block']],
  ['+#% to all maximum Resistances', ['所有抗性上限', 'maxFireResistance', 'maxColdResistance', 'maxLightningResistance', 'maxChaosResistance']],
  ['#% increased Mana Cost Efficiency', ['魔力消耗效能', 'manaCostEfficiency']],
  ['Gain #% of Physical Damage as Extra Cold Damage', ['额外获得物理伤害的冰霜伤害', 'extraPhysCold']],
  ['Gain #% of Physical Damage as Extra Lightning Damage', ['额外获得物理伤害的闪电伤害', 'extraPhysLightning']],
  ['Gain # Mana per Enemy Hit with Attacks', ['攻击击中回复魔力', 'attackManaOnHit']],
  ['Attacks have +#% to Critical Strike Chance', ['攻击基础暴击率', 'attackCritFlat']],
  ['+#% to Spell Critical Strike Chance', ['法术基础暴击率', 'spellCritFlat']],
  ['#% increased Dexterity', ['敏捷', 'dexterityPct']],
  ['#% increased Strength', ['力量', 'strengthPct']],
  ['#% increased Intelligence', ['智慧', 'intelligencePct']],
  ['#% increased Attributes', ['全属性', 'strengthPct', 'dexterityPct', 'intelligencePct']],
  ['+# to Maximum Endurance Charges', ['耐力球上限', 'maxEnduranceCharges']],
  ['+# to Maximum Frenzy Charges', ['狂怒球上限', 'maxFrenzyCharges']],
  ['+# to Maximum Power Charges', ['暴击球上限', 'maxPowerCharges']],
  ['+# to Minimum Frenzy Charges', ['最低狂怒球', 'minFrenzyCharges']],
  ['+# to Minimum Endurance Charges', ['最低耐力球', 'minEnduranceCharges']],
  ['You can apply an additional Curse', ['可额外施加一个诅咒', 'additionalCurse', {constant:1}]],
  ['Point Blank', ['零点射击', 'pointBlank', {constant:1}]],
  ['Resolute Technique', ['不灭之心', 'resoluteTechnique', {constant:1}]],
  ['Glancing Blows', ['侧击', 'glancingBlows', {constant:1}]],
  ['Versatile Combatant', ['全能战士', 'versatileCombatant', {constant:1}]],
  ['Cannot be Blinded', ['无法被致盲', 'blindImmune', {constant:1}]],
  ['Cannot be Ignited', ['无法被点燃', 'igniteImmune', {constant:1}]],
  ['Cannot be Poisoned', ['无法被中毒', 'poisonImmune', {constant:1}]],
  ['Bleeding cannot be inflicted on you', ['无法被施加流血', 'bleedImmune', {constant:1}]],
  ['Cannot be Knocked Back', ['无法被击退', 'cannotBeKnockedBack', {constant:1}]],
  ['Arrows Pierce an additional Target', ['箭矢额外穿透一个目标', 'pierce', {constant:1}]],
  ['Can have up to # additional Trap placed at a time', ['陷阱数量上限', 'trapLimit']],
  ['Unaffected by Burning Ground', ['不受燃烧地面影响', 'unaffectedByBurningGround', {constant:1}]],
  ['Unaffected by Chilled Ground', ['不受冰缓地面影响', 'unaffectedByChilledGround', {constant:1}]],
  ['Unaffected by Shocked Ground', ['不受感电地面影响', 'unaffectedByShockedGround', {constant:1}]],
  ['Unaffected by Desecrated Ground', ['不受亵渎地面影响', 'unaffectedByDesecratedGround', {constant:1}]],
  ['+#% chance to Suppress Spell Damage while moving', ['移动时法术压制率（战斗中生效）', 'suppressionWhileMovingPct']],
  ['# Physical Damage taken from Attack Hits', ['攻击击中承受的物理伤害减少', 'flatPhysicalReduction', {sign:-1}]],
  ['#% chance to Cause Monsters to Flee', ['击中使怪物逃跑几率', 'fleeOnHitChance']],
  ['#% of Damage is taken from Mana before Life', ['伤害先由魔力承担', 'manaBeforeLifeBonus']],
  ['+# Armour while stationary', ['静止时护甲', 'armor']],
  ['+# to Global Evasion Rating while moving', ['移动时闪避值（战斗中生效）', 'evasionRatingWhileMoving']],
  ['#% additional Physical Damage Reduction while stationary', ['静止时额外物理减伤', 'physicalReduction']],
  ['Regenerate # Life per second while moving', ['移动时每秒生命回复（战斗中生效）', 'lifeRegenWhileMovingFlat']],
  ['#% increased Action Speed', ['行动速度', 'actionSpeedPct']],
  ['#% increased Effect of Cold Ailments', ['冰霜异常效果', 'chillEffectPct', 'freezeEffectPct']],
  ['#% increased Effect of Shock', ['感电效果', 'shockEffectPct']],
  ['#% reduced Chaos Damage taken', ['混沌伤害承受减少', 'chaosDamageTakenLessPct']],
  ['#% reduced Cold Damage taken', ['冰霜伤害承受减少', 'coldDamageTakenLessPct']],
  ['#% reduced Fire Damage taken', ['火焰伤害承受减少', 'fireDamageTakenLessPct']],
  ['#% reduced Lightning Damage taken', ['闪电伤害承受减少', 'lightningDamageTakenLessPct']],
  ['Melee Hits have #% chance to Fortify', ['近战击中获得护体几率', 'fortifyOnHitChance']],
  ['#% chance to gain an Endurance Charge when you Stun an Enemy', ['击晕敌人时获得耐力球几率', 'enduranceChargeOnStunChance']],
  ['#% chance to gain Unholy Might for # seconds on Kill', ['击杀获得邪恶力量几率', 'unholyMightOnKillChance']],
  ['Enemies you Kill have a #% chance to Explode, dealing a tenth of their maximum Life as Physical Damage',
    ['击杀敌人爆炸几率（最大生命的十分之一物理伤害）', 'explodeOnKillChance', 'explodeOnKillLifePct', {fixed:{explodeOnKillLifePct:.1}}]],
  ['Enemies you Kill have a #% chance to Explode, dealing a quarter of their maximum Life as Physical Damage',
    ['击杀敌人爆炸几率（最大生命的四分之一物理伤害）', 'explodeOnKillChance', 'explodeOnKillLifePct', {fixed:{explodeOnKillLifePct:.25}}]],
]);

// Aura grants settle through the granted-persistent runtime
// (unique-skills descriptors scan corruption lines for these names);
// curse/mark grants have no true channel yet and stay labelled 未结算.
export const CORRUPTION_GRANTED_AURAS = new Map([
  ['Wrath', '愤怒'], ['Anger', '愤怒之焰'], ['Hatred', '憎恨'], ['Grace', '优雅'],
  ['Determination', '坚定'], ['Discipline', '纪律'], ['Haste', '迅捷'],
  ['Vitality', '活力'], ['Clarity', '清晰'], ['Malevolence', '怨毒'],
  ['Zealotry', '狂热'], ['Pride', '骄傲'], ['Purity of Fire', '火焰净化'],
  ['Purity of Ice', '冰霜净化'], ['Purity of Lightning', '闪电净化'],
  ['Purity of Elements', '元素净化'],
]);
const auraStatPrefix = name => name.replace(/ ([a-z])/g, (_, c) => c.toUpperCase())
  .replace(/^./, c => c.toLowerCase()).replaceAll(' ', '');

function parseCorruption(text, group, ranges) {
  // A quiver is only wearable with a bow. Reuse the attack-only flat damage rules.
  const bow = text.match(/^([\d()-]+) to ([\d()-]+) Added (Physical|Fire|Cold|Lightning|Chaos) Damage with Bow Attacks$/);
  if (bow) {
    const effect = equipmentLine(`Adds ${bow[1]} to ${bow[2]} ${bow[3]} Damage to Attacks`, group, ranges);
    effect.label = `弓${effect.label}`;
    return effect;
  }
  const offset = ranges.length;
  // Settled outside the stat sum: socketed supports and socketed-gem
  // quality are injected by unique-socketed, curse-on-hit by
  // unique-systems, aura grants by the granted-persistent runtime.
  // `settled` marks them so they are not labelled 未结算; they carry no
  // stats of their own here (no double counting).
  const support = text.match(/^Socketed Gems are [Ss]upported by Level (\d+) (.+)$/);
  if (support) return {offset, scope:'local', settled:true,
    label:`插槽内宝石获得 ${support[1]} 级${support[2]}辅助`};
  if (/^\+\([\d.-]+\)% to Quality of Socketed Gems$/.test(text) ||
      /^\+\d+% to Quality of Socketed Gems$/.test(text)) {
    // Keep the rolled range for validation/display; unique-socketed
    // reads the rolled value off corruptionMods.
    const effect = equipmentLine(text, group, ranges);
    return {offset, scope:'local', settled:true, label:'插槽内宝石品质',
      qualityRange:true};
  }
  const curse = text.match(/^Curse Enemies with (.+?) on Hit$/);
  if (curse) return {offset, scope:'global', settled:true,
    label:`击中时诅咒敌人：${curse[1]}`};
  const grant = text.match(/^Grants Level (\d+) (.+?) Skill$/);
  if (grant && CORRUPTION_GRANTED_AURAS.has(grant[2])) {
    return {offset, scope:'global', settled:true,
      label:`授予 ${grant[1]} 级${CORRUPTION_GRANTED_AURAS.get(grant[2])}（${grant[2]}）`};
  }
  const auraLine = text.match(/^(.+?) has \([\d.-]+\)% increased (Aura Effect|Mana Reservation Efficiency)$/);
  if (auraLine && CORRUPTION_GRANTED_AURAS.has(auraLine[1])) {
    const effect = equipmentLine(text, group, ranges);
    const prefix = auraStatPrefix(auraLine[1]);
    const stat = auraLine[2] === 'Aura Effect'
      ? `${prefix}AuraEffectPct` : `${prefix}ReservationEfficiency`;
    return {offset:effect.offset, scope:'global', stats:[stat], scale:100,
      label:`${CORRUPTION_GRANTED_AURAS.get(auraLine[1])}${auraLine[2] === 'Aura Effect' ? '光环效果' : '魔力保留效能'}`};
  }
  const effect = equipmentLine(text.replace(/ Damage to Spells and Attacks$/, ' Damage'), group, ranges);
  if (effect.stats) return effect;
  if (text === 'Unwavering Stance') {
    return {offset:effect.offset, scope:'global', label:'坚毅姿态', stats:['unwaveringStance'], constant:1};
  }
  const rule = extraRules.get(text.replace(numberPattern, '#'));
  if (!rule) return effect;
  const [label, ...rest] = rule;
  const options = typeof rest.at(-1) === 'object' ? rest.pop() : {};
  return {offset:effect.offset, scope:'global', label, stats:rest,
    scale:options.scale ?? (text.includes('%') ? 100 : 1),
    constant:options.constant, sign:options.sign, fixed:options.fixed};
}

export const CORRUPT_MODS = POB_CORRUPTION_ROWS.map(([id, lines, level, group, table, statOrder, tags]) => {
  const ranges = [];
  const effects = lines.map(text => parseCorruption(text, group, ranges));
  const mapped = effects.every(effect => effect.stats || effect.settled);
  return {id, lines, level, group, weights:POB_CORRUPTION_WEIGHTS[table], statOrder, tags, ranges, effects,
    mapped, partial:!mapped && effects.some(effect => effect.stats || effect.settled)};
});
const byId = new Map(CORRUPT_MODS.map(def => [def.id, def]));
const tagIds = new Map([
  ...ITEM_BASES.map((base, i) => [base.id, POB_BASE_TAG_IDS[i]]),
  ...UNIQUE_BASES.map((base, i) => [base.id, POB_UNIQUE_BASE_TAG_IDS[i]]),
  ...ITEM_BASE_EXTRA.map(base => [base.id, POB_BASE_TAG_IDS[ITEM_BASES.findIndex(b=>b.slot===base.slot)]]),
]);
const pools = new Map();

export function corruptionPool(item) {
  const index = tagIds.get(item?.baseId);
  if (index === undefined) return [];
  if (!pools.has(index)) {
    const tags = POB_BASE_TAGS[index].tags;
    const entries = [];
    for (const def of CORRUPT_MODS) {
      const weight = def.weights.find(([tag]) => tags.includes(tag))?.[1];
      if (weight > 0) entries.push({...def, weight});
    }
    pools.set(index, entries);
  }
  return pools.get(index).filter(def => def.level <= item.level);
}

// The preview and the rolled item use the same display rules. Original text
// stays visible for mechanics the combat engine cannot resolve yet.
function describe(effect, values) {
  const {offset, stats, scope, label, pair, scale, constant, settled, qualityRange} = effect;
  if (!stats && !settled) {
    let i = offset;
    const zh = translatedModText(effect.text, values.slice(i));
    return `${zh ?? effect.text.replace(numberPattern, () => values[i++])}（未结算）`;
  }
  if (constant || settled && !qualityRange) return label;
  if (qualityRange) return officialModLine(label, values[offset], {percent:true});
  const shown = effect.sign ? Math.abs(values[offset]) : values[offset];
  return pair
    ? officialModLine(label, `${values[offset]}–${values[offset + 1]}`, {pair:true})
    : officialModLine(label, shown, {percent:scale === 100});
}

export function corruptionRange(def) {
  const values = def.ranges.map(({min, max}) => min === max ? min : `${min}–${max}`);
  return def.effects.map(effect => describe(effect, values)).join(' · ');
}

export function corruptionLines(item) {
  const lines = [];
  for (const {id, values} of item.corruptionMods ?? []) {
    const def = byId.get(id);
    def.effects.forEach((effect, i) => {
      const {scope, stats, offset, pair, scale, constant, sign, fixed} = effect;
      const name = def.lines[i];
      const text = describe(effect, values);
      if (!stats) return lines.push({id, name, text});
      stats.forEach((stat, j) => {
        const k = offset + (pair ? j : 0);
        const value = fixed?.[stat] ?? constant ?? (sign ?? 1) * values[k] / scale;
        lines.push({id, name, scope, stat, value,
          min:fixed?.[stat] ?? constant ?? (sign ?? 1) * def.ranges[k].min / scale,
          max:fixed?.[stat] ?? constant ?? (sign ?? 1) * def.ranges[k].max / scale,
          text:j === 0 ? text : ''});
      });
    });
  }
  return lines;
}

export function validateCorruption(item) {
  const mods = item.corruptionMods;
  if (mods === undefined) return;
  // Tainted chaos can strip all explicit rolls after a successful double corruption.
  if (!Array.isArray(mods) || ![1, 2].includes(mods.length) || item.corrupted !== true || item.mirrored) {
    throw Error('腐化隐式无效。');
  }
  const pool = corruptionPool(item);
  const groups = new Set();
  for (const mod of mods) {
    const def = pool.find(entry => entry.id === mod?.id);
    if (!def || groups.has(def.group) || Object.keys(mod).length !== 2 ||
        !Array.isArray(mod.values) || mod.values.length !== def.ranges.length) {
      throw Error('腐化隐式的词缀组、部位或等级无效。');
    }
    groups.add(def.group);
    for (const [i, {min, max, step}] of def.ranges.entries()) {
      const value = mod.values[i];
      const scale = Math.round(1 / step);
      if (!Number.isFinite(value) || value < min || value > max || value !== Math.round(value * scale) / scale) {
        throw Error('腐化隐式数值超出范围或精度无效。');
      }
    }
  }
}
// Double corruption fee (user decision 2026-12-28: 收 2 崇高，不用
// 3 瓦尔，替代此前的无费用口径). Charged on every confirmed attempt,
// including the destroy outcome; refusals charge nothing.
export const DOUBLE_CORRUPT_COST = {exalt:2};
export function corruptionError(s,item){
  if(!item||!s.inventory.includes(item)||!['rare','unique'].includes(item.rarity))return '仅限行囊中的稀有或传奇装备。';
  if(item.protected||item.mirrored||item.corrupted||[...item.prefixes,...item.suffixes].some(a=>a.fractured))return '保护、分裂、镜像或已腐化装备不可用。';
  if(new Set(corruptionPool(item).map(def=>def.group)).size<2)return '此基底与物等没有两组可用腐化隐式。';
  if((s.currency?.exalt||0)<DOUBLE_CORRUPT_COST.exalt)return '双重腐化需要 2 颗崇高石开启。';
  return '';
}
export function grantCorruption(s, item, count) {
  let pool = corruptionPool(item);
  const mods = [];
  while (pool.length && mods.length < count) {
    let roll = random(s) * pool.reduce((sum, def) => sum + def.weight, 0);
    const selected = pool.find(def => (roll -= def.weight) < 0);
    mods.push({id:selected.id, values:selected.ranges.map(bounds => rollRange(bounds, () => random(s)))});
    pool = pool.filter(def => def.group !== selected.group);
  }
  if (!mods.length) return '仅腐化，当前基底与物等没有可用的腐化隐式。';
  item.corruptionMods = mods;
  syncUniqueSockets(item);
  return '获得腐化隐式：' + corruptionLines(item).map(line => line.text).filter(Boolean).join('、') + '。';
}
// Vaal orb white-socket outcome: one or more existing sockets turn white.
// This is the only source of white sockets on non-unique equipment.
export function grantWhiteSockets(s, item) {
  const colors = item.sockets?.colors;
  if (!colors?.length) return '仅腐化，属性不变。';
  // Fixed-colour / locked unique sockets cannot be recoloured even by
  // corruption (Tabula Rasa stays white, Skin of the Loyal cannot be
  // modified); the corruption itself still applies.
  const rule = socketRules(item);
  if (rule.locked || rule.colors || rule.white) return '仅腐化，固定插槽颜色不变。';
  const count = 1 + Math.floor(random(s) * colors.length);
  const indexes = colors.map((_, index) => index);
  for (let i = indexes.length - 1; i > 0; i--) {
    const j = Math.floor(random(s) * (i + 1));
    [indexes[i], indexes[j]] = [indexes[j], indexes[i]];
  }
  for (const index of indexes.slice(0, count)) colors[index] = '白';
  return `腐化：${count} 个插槽变为白色。`;
}
// Locus of Corruption altar outcome: every socket turns white. No
// sockets (or fixed-colour unique sockets) means the outcome has no
// visible effect, but the item is still corrupted (PoE Wiki).
export function grantAllWhiteSockets(item) {
  const colors = item.sockets?.colors;
  if (!colors?.length) return '全部插槽变为白色（此装备没有插槽）。';
  const rule = socketRules(item);
  if (rule.locked || rule.colors) return '固定插槽颜色不变。';
  item.sockets.colors = colors.map(() => '白');
  return `全部 ${colors.length} 个插槽变为白色。`;
}
// Double corruption follows the Locus of Corruption altar (3.19)
// outcomes with a user-set fee of 2 Exalted Orbs: four equally likely
// outcomes — destroy the item,
// grant two corrupted implicits, turn all sockets white, or brick it
// into a rare of the same base with six random affixes. `brickRare`
// is supplied by the engine (affix rolling lives there).
export function doubleCorrupt(s,item,confirm,brickRare){
  const reason=corruptionError(s,item);
  if(reason||confirm!==true)return {ok:false,message:reason||'请先确认永久损毁风险。'};
  spendCurrency(s,'exalt',DOUBLE_CORRUPT_COST.exalt);
  const outcome=Math.floor(random(s)*4);
  if(outcome===0){s.inventory.splice(s.inventory.indexOf(item),1);return {ok:true,message:'双重腐化：装备永久销毁。'};}
  item.corrupted=true;item.drop=false;
  if(outcome===1)return {ok:true,message:'双重腐化：'+grantCorruption(s,item,2)};
  if(outcome===2)return {ok:true,message:'双重腐化：'+grantAllWhiteSockets(item)};
  brickRare(s,item);
  return {ok:true,message:'双重腐化：装备被重铸为同基底稀有装备（6 条词缀）。'};
}
