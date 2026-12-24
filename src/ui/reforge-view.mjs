import { reforgeOffer } from '../items/reforge.mjs';

const tags = { any: '不限', life: '生命', attack: '攻击', defense: '防御', caster: '法术' };

export function reforgeView(s, item, esc) {
  if (!item) return '';

  function group(keep, heading) {
    const reasons = new Map();
    const buttons = Object.entries(tags).map(([tag, label]) => {
      const { reason, fee, cost, choices } = reforgeOffer(s, item, keep, tag);
      const blocked = reason || (!choices?.length && '没有可用词缀');
      if (blocked) {
        if (!reasons.has(blocked)) reasons.set(blocked, []);
        reasons.get(blocked).push(label);
      }
      const price = fee != null && cost != null ? `${fee} 金币 · ${cost} 混沌石` : '';
      const count = new Set(choices.map(d => d.group)).size;
      return `<button type="button" class="btn small" data-action="reforge" data-id="${esc(item.id)}" data-keep="${keep}" data-tag="${tag}"${blocked ? ` disabled title="${esc(blocked)}"` : ''}>
        <span>${label}${count ? ` · ${count} 组` : ''}${price ? `<br>${esc(price)}` : ''}</span></button>`;
    }).join('');
    const notes = Array.from(reasons, ([reason, labels]) =>
      `${labels.length === Object.keys(tags).length ? '' : labels.join('、') + '：'}${esc(reason)}`);
    return `<p><strong class="gold">${heading}</strong>${notes.length ? `<br>${notes.join('；')}` : ''}</p>
      <div class="bench-actions" role="group" aria-label="${heading}">${buttons}</div>`;
  }

  return `<details id="reforge-panel" class="panel bench-panel">
    <summary>定向重铸 · 保留前缀或后缀</summary>
    <p>重洗侧保留分裂词缀和词缀限制工艺，重洗后共 2–3 条，数量不会减少。指定类别必出至少一条带对应标签的新词缀。防御包括防御值、抗性和格挡。</p>
    ${group('prefixes', '保留前缀，重洗后缀')}
    ${group('suffixes', '保留后缀，重洗前缀')}
  </details>`;
}
