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
    <summary>双重腐化 · <strong class="red">25% 永久销毁装备</strong></summary>
    <p id="corruption-risk">神庙祭坛口径，费用 2 颗神圣石，四种结果各 25%：<strong class="red">永久销毁</strong> · 两条腐化隐式替换原有隐式 · 全部插槽变白 · 重铸为同基底稀有（6 条词缀）。幸存装备被腐化，无法再普通打造。</p>
    <details style="overflow-wrap:anywhere"><summary>${esc(item.baseName)} · 物等 ${item.level} · ${groups.size} 组 ${pool.length} 条隐式${unsettled ? ` · ${unsettled} 条未结算` : ''}</summary>
      <p>首条总权重 ${total}，第二条排除首条所在组后重新加权。标记「未结算」的效果抽中也不生效，仅如实展示。</p>
      <div style="max-height:20rem;overflow:auto;font-size:13px">${rows}</div>
    </details>
    ${reason ? `<p><strong class="gold">${esc(reason)}</strong></p>` : ''}
    <div class="bench-actions"><button type="button" class="btn small" style="min-block-size:44px" data-action="double-corrupt" data-id="${esc(item.id)}" aria-describedby="corruption-risk"${reason ? ' disabled' : ''}>双重腐化 · 神圣石 ×2</button></div>
  </details>`;
}
