import {random} from '../core/systems.mjs';
import {socketRules, syncUniqueSockets} from './unique-sockets.mjs';
import {ITEM_BASES, UNIQUE_BASES, ITEM_BASE_EXTRA} from './item-bases.mjs';
import {POB_BASE_TAG_IDS, POB_UNIQUE_BASE_TAG_IDS, POB_BASE_TAGS} from '../data/pob-mod-data.mjs';
import {parseLine, rollRange} from './pob-mods.mjs';
import {POB_CORRUPTION_ROWS, POB_CORRUPTION_WEIGHTS} from '../data/pob-corruption-data.mjs';
export {POB_CORRUPTION_SOURCE} from '../data/pob-corruption-data.mjs';

const numberPattern = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;
const extraRules = new Map([
  ['#% Chance to Block Attack Damage', ['攻击格挡', 'block']],
  ['+#% to maximum Chance to Block Attack Damage', ['攻击格挡上限', 'maxBlock']],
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
]);

function parseCorruption(text, group, ranges) {
  // A quiver is only wearable with a bow. Reuse the attack-only flat damage rules.
  const bow = text.match(/^([\d()-]+) to ([\d()-]+) Added (Physical|Fire|Cold|Lightning|Chaos) Damage with Bow Attacks$/);
  if (bow) {
    const effect = parseLine(`Adds ${bow[1]} to ${bow[2]} ${bow[3]} Damage to Attacks`, group, ranges);
    effect.label = `弓${effect.label}`;
    return effect;
  }
  const effect = parseLine(text.replace(/ Damage to Spells and Attacks$/, ' Damage'), group, ranges);
  if (effect.stats) return effect;
  if (text === 'Unwavering Stance') {
    return {offset:effect.offset, scope:'global', label:'坚毅姿态', stats:['unwaveringStance'], constant:1};
  }
  const rule = extraRules.get(text.replace(numberPattern, '#'));
  if (!rule) return effect;
  const [label, ...stats] = rule;
  return {offset:effect.offset, scope:'global', label, stats, scale:text.includes('%') ? 100 : 1};
}

export const CORRUPT_MODS = POB_CORRUPTION_ROWS.map(([id, lines, level, group, table, statOrder, tags]) => {
  const ranges = [];
  const effects = lines.map(text => parseCorruption(text, group, ranges));
  const mapped = effects.every(effect => effect.stats);
  return {id, lines, level, group, weights:POB_CORRUPTION_WEIGHTS[table], statOrder, tags, ranges, effects,
    mapped, partial:!mapped && effects.some(effect => effect.stats)};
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
  const {offset, stats, scope, label, pair, scale, constant} = effect;
  if (!stats) {
    let i = offset;
    return `${effect.text.replace(numberPattern, () => values[i++])}（未结算）`;
  }
  if (constant) return label;
  const amount = pair ? `${values[offset]} 至 ${values[offset + 1]}` : `+${values[offset]}${scale === 100 ? '%' : ''}`;
  return `${scope === 'local' ? '局部' : ''}${label} ${amount}`;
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
      const {scope, stats, offset, pair, scale, constant} = effect;
      const name = def.lines[i];
      const text = describe(effect, values);
      if (!stats) return lines.push({id, name, text});
      stats.forEach((stat, j) => {
        const k = offset + (pair ? j : 0);
        const value = constant ?? values[k] / scale;
        lines.push({id, name, scope, stat, value, min:constant ?? def.ranges[k].min / scale,
          max:constant ?? def.ranges[k].max / scale, text:j === 0 ? text : ''});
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
export function corruptionError(s,item){
  if(!item||!s.inventory.includes(item)||!['rare','unique'].includes(item.rarity))return '仅限行囊中的稀有或传奇装备。';
  if(item.protected||item.mirrored||item.corrupted||[...item.prefixes,...item.suffixes].some(a=>a.fractured))return '保护、分裂、镜像或已腐化装备不可用。';
  if(new Set(corruptionPool(item).map(def=>def.group)).size<2)return '此基底与物等没有两组可用腐化隐式。';
  return s.currency.vaal<3?'需要 3 枚瓦尔宝珠。':'';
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
export function doubleCorrupt(s,item,confirm){
  const reason=corruptionError(s,item);
  if(reason||confirm!==true)return {ok:false,message:reason||'请先确认永久损毁风险。'};
  const roll=random(s);s.currency.vaal-=3;
  if(roll<.25){s.inventory.splice(s.inventory.indexOf(item),1);return {ok:true,message:'双重腐化：装备永久销毁。'};}
  item.corrupted=true;item.drop=false;
  return {ok:true,message:'双重腐化：'+(roll<.5?'仅腐化，属性不变。':grantCorruption(s,item,2))};
}
