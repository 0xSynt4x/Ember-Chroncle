import { pobModText } from '../items/pob-mods.mjs';
import { unveilOffer } from '../items/unveil.mjs';

export function unveilView(s, item, esc) {
  if (!item) return '';
  const { reason, fee, choices, current, side } = unveilOffer(s, item);
  const ready = current && !reason && choices?.length;
  const heading = ready ? `${side === 'prefixes' ? '前缀' : '后缀'} T${current.tier} · ${choices.length} 项可选`
    : current?.unveiled ? '已揭露' : '暂无可揭露词缀';
  const buttons = ready && choices.map(mod => {
    const keep = mod.id === current.id;
    const cost = keep ? '保留原条 · 免费' : `改选 · ${fee} 金币`;
    return `<button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;overflow-wrap:anywhere;line-height:1.7" data-action="unveil" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}"${!keep && s.gold < fee ? ' disabled' : ''}>
      <span><strong class="gold">${esc(mod.name)}</strong><br>${esc(pobModText(mod))}<br>${esc(cost)}</span>
    </button>`;
  }).join('');
  return `<details id="unveil-panel" class="panel bench-panel">
    <summary>隐匿揭露 · ${esc(heading)}</summary>
    ${ready ? `<p>这条隐匿词缀只能揭露一次。所有候选均为同侧、同阶，确认后不能重选。${choices.length > 1 && s.gold < fee ? '金币不足，目前只能免费保留原条。' : ''}</p>
      <div class="bench-actions" role="group" aria-label="选择揭露词缀">${buttons}</div>`
      : `<p>${esc(reason || '先用隐匿石获得隐匿词缀，再来揭露。')}</p>`}
  </details>`;
}
