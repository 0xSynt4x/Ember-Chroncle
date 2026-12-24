import { CATALYSTS, catalystOffer } from '../items/catalyst.mjs';
import { RATIO_STATS, STAT_NAMES } from '../core/data.mjs';

const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 4 });

function changeLine({ stat, before, after }) {
  const ratio = RATIO_STATS.includes(stat);
  const amount = value => ratio ? `${number.format(value * 100)}%` : number.format(value);
  return `${after < before ? '↓' : after > before ? '↑' : '＝'} ${STAT_NAMES[stat] || stat} ${amount(before)} → ${amount(after)}`;
}

export function catalystView(s, item, esc) {
  if (!item) return '';
  const current = item.catalyst;
  const heading = current ? `${CATALYSTS[current.tag]}品质 ${current.quality}%` : '未催化';
  const buttons = Object.entries(CATALYSTS).map(([tag, label]) => {
    const { reason, fee, quality, changes } = catalystOffer(s, item, tag);
    const switching = current && current.tag !== tag;
    const target = quality == null ? '' : ` · ${switching ? '改为' : ''}${quality}%`;
    const lines = (changes || []).map(changeLine);
    if (fee != null) lines.push(`1 凝烬精华 · ${fee} 金币`);
    if (reason) lines.push(reason);
    return `<button type="button" class="btn small" style="flex:1 1 12rem;min-inline-size:0;overflow-wrap:anywhere;line-height:1.7" data-action="catalyze" data-id="${esc(item.id)}" data-tag="${tag}"${reason ? ' disabled' : ''}>
      <span><strong class="gold">${esc(label + target)}</strong>${lines.map(line => `<br>${esc(line)}`).join('')}</span>
    </button>`;
  }).join('');
  return `<details id="catalyst-panel" class="panel bench-panel">
    <summary>首饰催化 · ${esc(heading)}</summary>
    <p>仅限稀有戒指、腰带和项链。专属品质只强化同类显式词缀，每次提高 5 个百分点，最高 20%。换类会移除原加成，新品质从 5% 开始。</p>
    <div class="bench-actions" role="group" aria-label="选择催化类别">${buttons}</div>
  </details>`;
}
