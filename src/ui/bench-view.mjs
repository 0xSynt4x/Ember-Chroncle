// Crafting bench panel: recipe list on the right of the selected item,
// grouped meta / prefix / suffix like the PoE1 bench, each with its cost.
import {benchRecipes, craftedAffixes, craftedLimit, REMOVE_CRAFTED_COST, META_GROUPS} from '../items/crafting-bench.mjs';
import {pobModText} from '../items/pob-mods.mjs';
import {CURRENCIES} from '../core/data.mjs';

const currencyName = id => CURRENCIES.find(c => c.id === id)?.name || id;
export const costText = cost =>
  Object.entries(cost).map(([id, n]) => `${currencyName(id)} ×${n}`).join(' + ');

export function benchView(s, item, esc) {
  if (!item) return '';
  if (!['magic','rare'].includes(item.rarity) || item.corrupted || item.mirrored)
    return `<section class="panel bench-panel"><div class="panel-head"><h2 class="panel-title">工艺台</h2></div>
      <p class="bench-note">工艺台需要未腐化的魔法或稀有装备。</p></section>`;
  const crafted = craftedAffixes(item);
  const recipes = benchRecipes(s, item);
  const group = (title, list) => list.length ? `<h3 class="bench-group">${title} · ${list.length}</h3>
    <div class="bench-recipes">${list.map(({mod, cost, text, blocked, unmapped}) =>
      `${blocked ? `<span class="tip-wrap" data-tip="${esc(blocked)}">` : ''}<button type="button" class="bench-recipe" data-action="bench" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}"
        ${blocked ? `disabled aria-label="${esc(text)}，${esc(blocked)}"` : ''}>
        <span class="bench-recipe-text">${esc(text)}${unmapped ? ' · 未结算' : ''}</span>
        <span class="bench-recipe-cost">${esc(costText(cost))}</span>
      </button>${blocked ? '</span>' : ''}`).join('')}</div>` : '';
  const current = crafted.length ? `<div class="bench-current">
      ${crafted.map(a => `<span class="bench-crafted">${esc(META_GROUPS[a.group]?.name || pobModText(a))}</span>`).join('')}
      <button type="button" class="btn small" data-action="bench" data-id="${esc(item.id)}" data-mod="remove">
        移除工艺词缀 · ${esc(costText(REMOVE_CRAFTED_COST))}</button></div>` : '';
  return `<section class="panel bench-panel"><div class="panel-head">
      <h2 class="panel-title">工艺台</h2>
      <span class="panel-sub">工艺词缀 ${crafted.length}/${craftedLimit(item)}</span></div>
    ${current}
    ${group('元工艺', recipes.filter(r => r.meta))}
    ${group('前缀', recipes.filter(r => !r.meta && r.mod.side === 'prefixes'))}
    ${group('后缀', recipes.filter(r => !r.meta && r.mod.side === 'suffixes'))}
    ${recipes.length ? '' : '<p class="bench-note">没有符合部位与物等的配方。</p>'}
  </section>`;
}
