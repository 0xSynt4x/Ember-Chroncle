import { elevateOffer } from '../items/elevate.mjs';
import { pobElevationFor, pobModText } from '../items/pob-mods.mjs';

export function elevateView(s, item, esc) {
  if (!item) return '';
  const { reason, fee, choices = [] } = elevateOffer(s, item);
  const buttons = choices.map(mod => {
    const target = pobElevationFor(item, mod.id);
    const preview = bound => pobModText({id:target.id, values:target.ranges.map(range => range[bound])});
    const low = preview('min'), high = preview('max');
    return `<button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;min-block-size:44px;white-space:normal;overflow-wrap:anywhere;line-height:1.7" data-action="elevate" data-id="${esc(item.id)}" data-mod="${esc(mod.id)}"${reason ? ' disabled' : ''}>
      <span><strong class="gold">升华 · ${esc(mod.name)} T1</strong><br>${esc(pobModText(mod))}<br>→ ${esc(target.name)}（物等 ${target.level}）<br>${low === high ? esc(low) : `下限 ${esc(low)}<br>上限 ${esc(high)}`}</span>
    </button>`;
  }).join('');
  return `<details id="elevate-panel" class="panel bench-panel">
    <summary>势力升华 · ${choices.length ? `${choices.length} 条候选词缀` : '暂无可升华词缀'}</summary>
    <p>选择一条 T1 势力词缀，按对应升华阶级重新掷值。已有升华词缀的装备无法使用。预览不含催化加成。</p>
    <p>每次消耗 1 枚支配之玉${fee == null ? '' : ` · ${esc(String(fee))} 金币`}${reason ? `<br><strong class="gold">${esc(reason)}</strong>` : ''}</p>
    ${buttons ? `<div class="bench-actions" role="group" aria-label="选择升华词缀">${buttons}</div>` : ''}
  </details>`;
}
