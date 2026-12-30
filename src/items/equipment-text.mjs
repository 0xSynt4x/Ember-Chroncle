import {UNIQUE_NAMES_ZH, UNIQUE_LINES_ZH, MOD_TEXTS_ZH, MOD_NAMES_ZH} from '../data/equipment-text-zh.mjs';
import {JEWEL_VARIANT_NAMES_ZH} from '../data/display-names-zh.mjs';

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
  const bare = replica ? name.slice(8) : name;
  const split = bare.indexOf(' (');
  if (split > 0 && bare.endsWith(')') && UNIQUE_NAMES_ZH[bare.slice(0, split)]) {
    const variant = bare.slice(split + 2, -1);
    return `${replica ? '仿品·' : ''}${UNIQUE_NAMES_ZH[bare.slice(0, split)]}（${JEWEL_VARIANT_NAMES_ZH[variant] || variant}）`;
  }
  const zh = UNIQUE_NAMES_ZH[bare];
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

// Official Chinese modifier phrasing from the internal noun label:
// "物理伤害提高 41%", "攻击附加 3–6 火焰伤害", "火焰抗性 +9%".
// The word 局部 never appears in the original tooltip.
export function officialModLine(label, amount, {pair = false, percent = false} = {}) {
  const text = String(label || '').replace(/^局部/, '');
  if (pair) {
    const added = /^(.+附加)(.+伤害)$/.exec(text);
    return added ? `${added[1]} ${amount} ${added[2]}` : `${text} ${amount}`;
  }
  if (percent) {
    const value = Number(amount);
    if (!Number.isFinite(value)) {
      if (/(提高|降低)$/.test(text)) return `${text} ${amount}%`;
      if (/几率|抗性$|上限$|倍率$|加成$|减免$|穿透$|转为|偷取|补偿为|恢复最大/.test(text))
        return `${text} +${amount}%`;
      const noun = text.endsWith('持续时间') ? text : text.endsWith('时间') ? `${text.slice(0, -2)}持续时间` : text;
      return `${noun}提高 ${amount}%`;
    }
    const shown = Math.round(Math.abs(value) * 1e6) / 1e6;
    if (/(提高|降低)$/.test(text)) return `${text} ${shown}%`;
    if (/几率|抗性$|上限$|倍率$|加成$|减免$|穿透$|转为|偷取|补偿为|恢复最大|额外.+伤害$|承受.+提高/.test(text))
      return `${text} ${value >= 0 ? '+' : ''}${Math.round(value * 1e6) / 1e6}%`;
    const noun = text.endsWith('持续时间') ? text : text.endsWith('时间') ? `${text.slice(0, -2)}持续时间` : text;
    return `${noun}${value >= 0 ? '提高' : '降低'} ${shown}%`;
  }
  const value = Number(amount);
  const reflect = /^(对.+反射)(.+伤害)$/.exec(text);
  if (reflect && Number.isFinite(value)) return `${reflect[1]} ${value} 点${reflect[2]}`;
  if (text.endsWith('额外箭矢') && Number.isFinite(value))
    return `${text.slice(0, -4)}额外发射 ${value} 枚箭矢`;
  if (text.endsWith('额外投射物') && Number.isFinite(value))
    return `${text.slice(0, -5)}额外发射 ${value} 枚投射物`;
  return `${text} ${Number.isFinite(value) && value >= 0 ? '+' : ''}${amount}`;
}

export function translatedModText(text, values) {
  const zh = MOD_TEXTS_ZH[text] ?? UNIQUE_LINES_ZH[text];
  if (!zh) return null;
  let index = 0;
  return zh.replace(NUMBER, () => String(values[index++]));
}
