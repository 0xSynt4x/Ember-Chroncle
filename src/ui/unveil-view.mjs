import { pobModText } from '../items/pob-mods.mjs';
import { unveilOffer } from '../items/unveil.mjs';

// 揭露台面：三张隐匿牌（马赛克帘+金名+蓝词条），官方揭露三选一式。
export function unveilView(s, item, esc) {
  if (!item) return '';
  const { reason, choices, current, side } = unveilOffer(s, item);
  const ready = current && !reason && choices?.length;
  const heading = ready ? `${side === 'prefixes' ? '隐匿前缀' : '隐匿后缀'} · 三选一`
    : current?.unveiled ? '已揭露' : '暂无可揭露词缀';
  const cards = ready && choices.map(mod => `
    <button type="button" class="unveil-card" data-action="unveil" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}">
      <span class="unveil-veil" aria-hidden="true"></span>
      <strong class="unveil-name">${esc(mod.name)}</strong>
      <span class="unveil-choice-text">${esc(pobModText(mod))}</span>
    </button>`).join('');
  return `<section id="unveil-panel" class="panel bench-panel unveil-stage-panel">
    <h3 class="bench-group"><span>${esc(heading)}</span><i aria-hidden="true"></i></h3>
    ${ready ? `<div class="unveil-cards" role="group" aria-label="选择揭露词缀">${cards}</div>`
      : `<p class="bench-note">${esc(reason || '先获取隐匿词缀')}</p>`}
  </section>`;
}
