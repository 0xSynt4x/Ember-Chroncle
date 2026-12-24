import { corruptionError, corruptionPool, corruptionRange } from '../items/corruption.mjs';

export function corruptionView(s, item, esc) {
  if (!item) return '';
  const reason = corruptionError(s, item);
  const pool = corruptionPool(item);
  const groups = new Set(pool.map(def => def.group));
  const total = pool.reduce((sum, def) => sum + def.weight, 0);
  const rows = pool.map(def => `<div style="padding-block:4px">
    <span class="${def.mapped ? 'gold' : ''}">${esc(corruptionRange(def))}</span>
    <small style="display:block">物等 ${def.level} 起 · 权重 ${def.weight} · ${esc(def.group)}</small></div>`).join('');
  return `<details id="corruption-panel" class="panel bench-panel">
    <summary>双重腐化 · <strong class="red">25% 永久销毁装备</strong></summary>
    <p>仅限行囊中的稀有或传奇装备。受保护、已投保、分裂、镜像或已腐化的装备不可用。</p>
    <p id="corruption-risk"><strong class="red">25% 永久销毁</strong> · 25% 仅腐化 · 50% 用两条不同组的腐化隐式替换原有隐式，包括基底、异界或传奇隐式。</p>
    <details style="overflow-wrap:anywhere"><summary>${esc(item.baseName)} · 物等 ${item.level} · ${groups.size} 组 ${pool.length} 条隐式</summary>
      <p>首条总权重 ${total}，第二条排除首条所在组后重新加权。标记「未结算」的效果仅供查看。</p>
      <div style="max-height:20rem;overflow:auto;font-size:13px">${rows}</div>
    </details>
    <p>消耗 3 枚瓦尔宝珠 · 持有 ${esc(String(s.currency?.vaal ?? 0))} 枚${reason ? `<br><strong class="gold">${esc(reason)}</strong>` : ''}</p>
    <div class="bench-actions"><button type="button" class="btn small" style="min-block-size:44px" data-action="double-corrupt" data-id="${esc(item.id)}" aria-describedby="corruption-risk"${reason ? ' disabled' : ''}>双重腐化</button></div>
  </details>`;
}
