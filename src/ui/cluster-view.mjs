import { clusterRows } from '../core/clusters.mjs';
import { passivePoints } from '../core/engine.mjs';

const sizes = ['大型', '中型', '小型'];
const buttonStyle = 'min-inline-size:0;min-block-size:44px;white-space:normal;overflow-wrap:anywhere;line-height:1.7';

export function clusterView(s, esc) {
  const rows = clusterRows(s);
  const layers = rows.map(({ size, seed, locked, nodes }) => {
    const generated = seed !== null;
    const spent = nodes.filter(node => node.active).length;
    const child = rows.some(row => row.size > size && row.seed !== null);
    const blocked = child ? '先移除下层星团' : spent ? '先退回本层全部天赋点' : '';
    const rollReason = blocked || locked;
    const label = `${sizes[size]}星团`;
    const action = `type="button" class="btn small" data-action="cluster" data-size="${size}"`;
    const branches = nodes.map(({ name, text, parent, active, reason }, index) => {
      const path = parent < 0 ? '入口' : `接自 ${parent + 1} · ${esc(nodes[parent].name)}`;
      const operation = active ? '退点' : '点亮 · 1 点';
      return `<button ${action} data-op="toggle" data-index="${index}" aria-pressed="${active}" style="${buttonStyle};flex:1 1 12rem;text-align:start;justify-content:start;opacity:${reason?'.8':'1'}"${reason ? ' disabled' : ''}>
        <span><span class="muted">${path}</span><br>
          <strong${active ? ' class="gold"' : ''}>${index + 1} · ${esc(name)}${active ? '（已点亮）' : ''}</strong><br>
          ${esc(text)}<br>${reason ? esc(reason) : operation}</span>
      </button>`;
    }).join('');
    return `<p><strong class="gold">${label}</strong> · ${generated ? `已点亮 ${spent}/${nodes.length} · 种子 ${seed}` : '未生成'}${rollReason ? `<br>${esc(rollReason)}` : ''}</p>
      <div class="bench-actions" role="group" aria-label="${label}操作">
        <button ${action} data-op="roll" style="${buttonStyle}"${rollReason ? ' disabled' : ''}>${generated ? '重抽' : '生成'} · 1000 金币</button>
        ${generated ? `<button ${action} data-op="remove" style="${buttonStyle}"${blocked ? ' disabled' : ''}>免费移除</button>` : ''}
      </div>
      ${branches ? `<div class="bench-actions" role="group" aria-label="${label}分支">${branches}</div>` : ''}`;
  }).join('');
  return `<details id="cluster-panel" class="panel bench-panel">
    <summary>星团珠宝 · 剩余 ${passivePoints(s)} 天赋点</summary>
    <p>从职业起点延伸，和主树共用点数。每处消耗 1 点，点亮子插槽可生成下一层。星团免费退点，重置主树不影响星团。</p>
    <p>重抽或移除前，先移除下层星团，再从分支末端退回本层所有点数。</p>
    ${layers}
  </details>`;
}
