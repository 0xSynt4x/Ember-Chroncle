// Crafting bench panel: official-bench style plaques — recipe rows as
// engraved plates with currency-icon cost chips, grouped meta/prefix/suffix.
import {benchRecipes, craftedAffixes, craftedLimit, REMOVE_CRAFTED_COST, META_GROUPS} from '../items/crafting-bench.mjs';
import {pobModText} from '../items/pob-mods.mjs';
import {CURRENCIES} from '../core/data.mjs';
import {currencyIcon} from './poe-icon.mjs';

const currencyName = id => CURRENCIES.find(c => c.id === id)?.name || id;
export const costText = cost =>
  Object.entries(cost).map(([id, n]) => `${currencyName(id)} ×${n}`).join(' + ');
// 费用图形化：通货真实图标+数量，名称走悬停/读屏。
const costChips = (cost, esc) => `<span class="bench-cost-chips">${Object.entries(cost).map(([id, n]) =>
  `<span class="bench-cost-chip" data-tip="${esc(currencyName(id))} ×${n}">${currencyIcon(id)}<b>×${n}</b><span class="sr-only">${esc(currencyName(id))} ×${n}</span></span>`).join('')}</span>`;

export const BENCH_CONFIRM_CURRENCIES = ['exalt','divine','annul','vaal','mirror','fracture','ancient','awakener','dominance'];
export const benchNeedsConfirm = cost => Object.keys(cost || {})
  .some(id => BENCH_CONFIRM_CURRENCIES.includes(id));

export function benchView(s, item, esc) {
  if (!item) return '';
  if (!['magic','rare'].includes(item.rarity) || item.corrupted || item.mirrored)
    return `<section class="panel bench-panel bench-stage-panel"><p class="bench-note">需未腐化魔法 / 稀有装备</p></section>`;
  const crafted = craftedAffixes(item);
  const limit = craftedLimit(item);
  const recipes = benchRecipes(s, item);
  const group = (title, list) => list.length ? `<h3 class="bench-group"><span>${title}</span><i aria-hidden="true"></i><b>${list.length}</b></h3>
    <div class="bench-recipes">${list.map(({mod, cost, text, blocked, unmapped}) =>
      `${blocked ? `<span class="tip-wrap" data-tip="${esc(blocked)}">` : ''}<button type="button" class="bench-recipe" data-action="bench" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}"
        ${blocked ? `disabled aria-label="${esc(text)}，${esc(blocked)}"` : `aria-label="${esc(text)}，${esc(costText(cost))}"`}>
        <span class="bench-recipe-gem" aria-hidden="true"></span>
        <span class="bench-recipe-text">${esc(text)}${unmapped ? ' · 未结算' : ''}</span>
        ${costChips(cost, esc)}
      </button>${blocked ? '</span>' : ''}`).join('')}</div>` : '';
  const pips = Array.from({length: Math.max(limit, crafted.length)}, (_, i) =>
    `<span class="bench-pip${i < crafted.length ? ' filled' : ''}" aria-hidden="true"></span>`).join('');
  const current = `<div class="bench-current">
      <span class="bench-pips" data-tip="工艺 ${crafted.length}/${limit}">${pips}<span class="sr-only">工艺 ${crafted.length}/${limit}</span></span>
      ${crafted.map(a => `<span class="bench-crafted">${esc(META_GROUPS[a.group]?.name || pobModText(a))}</span>`).join('')}
      ${crafted.length ? `<button type="button" class="btn small bench-remove" data-action="bench" data-id="${esc(item.id)}" data-mod="remove"
        aria-label="移除工艺，${esc(costText(REMOVE_CRAFTED_COST))}">移除 ${costChips(REMOVE_CRAFTED_COST, esc)}</button>` : ''}</div>`;
  return `<section class="panel bench-panel bench-stage-panel">
    ${current}
    ${group('元工艺', recipes.filter(r => r.meta))}
    ${group('前缀', recipes.filter(r => !r.meta && r.mod.side === 'prefixes'))}
    ${group('后缀', recipes.filter(r => !r.meta && r.mod.side === 'suffixes'))}
    ${recipes.length ? '' : '<p class="bench-note">无配方</p>'}
  </section>`;
}
