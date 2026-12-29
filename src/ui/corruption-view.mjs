import { corruptionError, corruptionPool, corruptionRange } from '../items/corruption.mjs';
import { currencyIcon } from './poe-icon.mjs';

// 腐化祭坛：四结果转盘图形 + 隐式池牌格 + 祭坛按钮，不堆说明文字。
export function corruptionView(s, item, esc) {
  if (!item) return '';
  const reason = corruptionError(s, item);
  const pool = corruptionPool(item);
  const groups = new Set(pool.map(def => def.group));
  const unsettled = pool.filter(def => !def.mapped).length;
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  const rows = pool.map(def => `<div class="corruption-pool-row${def.mapped ? '' : ' unsettled'}">
    <span class="corruption-pool-text">${esc(corruptionRange(def))}${def.mapped ? '' : ' · 未结算'}</span>
    <small>物等 ${def.level} 起 · 权重 ${def.weight} · ${esc(def.group)}</small></div>`).join('');
  const wheel = `<div class="corruption-wheel" role="img" aria-label="四结果各 25%：销毁、双腐化隐式、全白孔、重铸稀有">
      <span class="corruption-wheel-core">25%<small>×4</small></span>
      <span class="corruption-wheel-label wl-destroy">销毁</span>
      <span class="corruption-wheel-label wl-implicit">双隐式</span>
      <span class="corruption-wheel-label wl-socket">全白孔</span>
      <span class="corruption-wheel-label wl-reforge">重铸稀有</span>
    </div>`;
  return `<section id="corruption-panel" class="panel bench-panel corruption-stage-panel">
    <div class="corruption-altar">
      ${wheel}
      <div class="corruption-altar-side">
        <p id="corruption-risk">四结果各 25%：<strong class="red">销毁</strong> · 双腐化隐式 · 全白孔 · 重铸稀有 6 词缀。幸存后不可普通打造。</p>
        ${reason ? `<p class="corruption-reason"><strong class="gold">${esc(reason)}</strong></p>` : ''}
        <button type="button" class="btn corruption-open" data-action="double-corrupt" data-id="${esc(item.id)}" aria-describedby="corruption-risk"${reason ? ' disabled' : ''}>
          开启祭坛 ${currencyIcon('exalt')}<b>崇高石 ×2</b></button>
      </div>
    </div>
    <details class="corruption-pool"><summary>${esc(item.baseName)} · 物等 ${item.level} · ${groups.size} 组 ${pool.length} 条隐式${unsettled ? ` · ${unsettled} 条未结算` : ''} · 总权重 ${total}</summary>
      <div class="corruption-pool-grid">${rows}</div>
    </details>
  </section>`;
}
