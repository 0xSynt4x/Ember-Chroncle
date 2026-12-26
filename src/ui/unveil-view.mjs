import { pobModText } from '../items/pob-mods.mjs';
import { unveilOffer } from '../items/unveil.mjs';

export function unveilView(s, item, esc) {
  if (!item) return '';
  const { reason, choices, current, side } = unveilOffer(s, item);
  const ready = current && !reason && choices?.length;
  const heading = ready ? `${side === 'prefixes' ? '前缀' : '后缀'} T${current.tier} · ${choices.length} 项可选`
    : current?.unveiled ? '已揭露' : '暂无可揭露词缀';
  const buttons = ready && choices.map(mod => {
    const keep = mod.id === current.id;
    const cost = keep ? '保留原条' : '改选';
    return `<button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;overflow-wrap:anywhere;line-height:1.7" data-action="unveil" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}">
      <span><strong class="gold">${esc(mod.name)}</strong><br>${esc(pobModText(mod))}<br>${esc(cost)}</span>
    </button>`;
  }).join('');
  return `<details id="unveil-panel" class="panel bench-panel">
    <summary>隐匿揭露 · ${esc(heading)}</summary>
    ${ready ? `<p>这条隐匿词缀只能揭露一次。所有候选均为同侧、同阶，确认后不能重选。</p>
      <div class="bench-actions" role="group" aria-label="选择揭露词缀">${buttons}</div>`
      : `<p>${esc(reason || '先用隐匿混沌石或隐匿崇高石获得隐匿词缀，再来揭露。')}</p>`}
  </details>`;
}
