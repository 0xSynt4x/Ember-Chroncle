import {UNIQUE_NAMES_ZH, UNIQUE_LINES_ZH, MOD_TEXTS_ZH, MOD_NAMES_ZH} from '../data/equipment-text-zh.mjs';

// Display-only Chinese for equipment: internal English names/text stay
// as save/registry keys, every player-facing surface goes through here.
export function uniqueDisplayName(def) {
  if (!def) return '';
  if (!/[A-Za-z]{2,}/.test(def.name)) return def.name;
  const replica = def.english?.startsWith('Replica ');
  const key = replica ? def.english.slice(8) : def.english;
  const zh = UNIQUE_NAMES_ZH[key];
  return zh ? (replica ? `仿品·${zh}` : zh) : def.name;
}

export function englishNameZh(name) {
  if (!name || !/[A-Za-z]{2,}/.test(name)) return name;
  const replica = name.startsWith('Replica ');
  const zh = UNIQUE_NAMES_ZH[replica ? name.slice(8) : name];
  return zh ? (replica ? `仿品·${zh}` : zh) : name;
}

export const modNameZh = name => MOD_NAMES_ZH[name] ?? name;

// Item name as shown: legacy saves carry the English unique name.
export function itemDisplayName(item, def) {
  if (!item) return '';
  if (!def) {
    if (item.rarity === 'magic') {
      const pre = item.prefixes?.[0] ? modNameZh(item.prefixes[0].name) : '';
      const suf = item.suffixes?.[0] ? ` · ${modNameZh(item.suffixes[0].name)}` : '';
      return `${pre}${item.baseName}${suf}`;
    }
    return item.name;
  }
  const zh = uniqueDisplayName(def);
  if (item.name === `${def.name} · ${item.baseName}`) return `${zh} · ${item.baseName}`;
  return item.name;
}

const EXTRA_LINES_ZH = {
  'Recover (1-3)% of Life when you Kill an Enemy during Effect': '效果期间，击杀敌人时回复 (1-3)% 生命',
  'Recover (1-3)% of Mana when you Kill an Enemy during Effect': '效果期间，击杀敌人时回复 (1-3)% 魔力',
  'Recover (1-3)% of Energy Shield when you Kill an Enemy during Effect': '效果期间，击杀敌人时回复 (1-3)% 能量护盾',
  '15% of Damage Taken from Hits is Leeched as Life during Effect': '效果期间，击中承受伤害的 15% 被偷取为生命',
  '(20-30)% increased Rarity of Items found during Effect': '效果期间，物品稀有度提高 (20-30)%',
  '50% Chance to avoid being Stunned during Effect': '效果期间，50% 几率避免被眩晕',
  'Regenerate 3% of Life per second during Effect': '效果期间，每秒回复 3% 生命',
  '(60-80)% reduced Reflected Damage taken during Effect': '效果期间，承受的反射伤害降低 (60-80)%',
  'Your Physical Damage can Ignite during Effect': '效果期间，你的物理伤害可以点燃',
  'Enemies Ignited by you during Effect have Malediction': '效果期间，被你点燃的敌人受到诅咒',
  'You can apply an additional Curse during Effect': '效果期间，你可以额外施加一个诅咒',
  'Ignites you inflict during Effect spread to other Enemies within 1.5 metres': '效果期间，你施加的点燃会扩散到 1.5 米内的其他敌人',
  'Leech 1.5% of Expected Ignite Damage as Life when you Ignite an Enemy during Effect': '效果期间，点燃敌人时偷取预期点燃伤害 1.5% 的生命',
};
const RANGE = /\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g;
const NUMBER = /-?\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)|-?\d+(?:\.\d+)?/g;

// Translated modifier line with rolled values substituted in order.
// Returns null when no translation exists (caller keeps old text).
export function translatedLineText(text, values) {
  const zh = UNIQUE_LINES_ZH[text] ?? MOD_TEXTS_ZH[text] ?? EXTRA_LINES_ZH[text];
  if (!zh) return null;
  if (!values) return zh;
  let index = 0;
  const filled = zh.replace(RANGE, () => String(values[index++]))
    .replaceAll('+-', '-');
  return filled;
}

export function translatedModText(text, values) {
  const zh = MOD_TEXTS_ZH[text] ?? UNIQUE_LINES_ZH[text];
  if (!zh) return null;
  let index = 0;
  return zh.replace(NUMBER, () => String(values[index++]));
}
