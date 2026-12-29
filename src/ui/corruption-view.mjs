import { corruptionError, corruptionPool, corruptionRange } from '../items/corruption.mjs';

export function corruptionView(s, item, esc) {
  if (!item) return '';
  const reason = corruptionError(s, item);
  const pool = corruptionPool(item);
  const groups = new Set(pool.map(def => def.group));
  const unsettled = pool.filter(def => !def.mapped).length;
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  const rows = pool.map(def => `<div style="padding-block:4px">
    <span class="${def.mapped ? 'gold' : ''}">${esc(corruptionRange(def))}</span>
    <small style="display:block">物等 ${def.level} 起 · 权重 ${def.weight} · ${esc(def.group)}</small></div>`).join('');
  return `<details id="corruption-panel" class="panel bench-panel">
    <summary><strong class="red">25% 销毁</strong></summary>
    <p id="corruption-risk">四结果各 25%：<strong class="red">销毁</strong> · 双腐化隐式 · 全白孔 · 重铸稀有 6 词缀。幸存后不可普通打造。</p>
    <details style="overflow-wrap:anywhere"><summary>${esc(item.baseName)} · 物等 ${item.level} · ${groups.size} 组 ${pool.length} 条隐式${unsettled ? ` · ${unsettled} 条未结算` : ''}</summary>
      <p>总权重 ${total} · 第二条排除同组${unsettled?' · 未结算抽中不生效':''}</p>
      <div style="max-height:20rem;overflow:auto;font-size:13px">${rows}</div>
    </details>
    ${reason ? `<p><strong class="gold">${esc(reason)}</strong></p>` : ''}
    <div class="bench-actions"><button type="button" class="btn small" style="min-block-size:44px" data-action="double-corrupt" data-id="${esc(item.id)}" aria-describedby="corruption-risk"${reason ? ' disabled' : ''}>开启 · 崇高石 ×2</button></div>
  </details>`;
}
