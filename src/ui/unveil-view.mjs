import { pobModText } from '../items/pob-mods.mjs';
import { unveilOffer } from '../items/unveil.mjs';

export function unveilView(s, item, esc) {
  if (!item) return '';
  const { reason, choices, current, side } = unveilOffer(s, item);
  const ready = current && !reason && choices?.length;
  const heading = ready ? `${side === 'prefixes' ? '隐匿前缀' : '隐匿后缀'} · 三选一`
    : current?.unveiled ? '已揭露' : '暂无可揭露词缀';
  const buttons = ready && choices.map(mod => `
    <button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;overflow-wrap:anywhere;line-height:1.7" data-action="unveil" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}">
      <span><strong class="gold">${esc(mod.name)}</strong><br>${esc(pobModText(mod))}</span>
    </button>`).join('');
  return `<details id="unveil-panel" class="panel bench-panel">
    <summary>隐匿揭露 · ${esc(heading)}</summary>
    ${ready ? `<p>选一条揭露，揭露后才生效，并解锁对应工艺配方。</p>
      <div class="bench-actions" role="group" aria-label="选择揭露词缀">${buttons}</div>`
      : `<p>${esc(reason || '先用隐匿混沌石或隐匿崇高石获得隐匿词缀，再来揭露。')}</p>`}
  </details>`;
}
