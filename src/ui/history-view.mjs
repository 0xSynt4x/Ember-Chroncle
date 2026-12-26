import { SOCKETS as slots, socketUnlocked } from '../game/jewels.mjs';
import { historyPreview, HISTORY_MODES } from '../game/history.mjs';

const kinds = { small: '小点', travel: '属性通路', notable: '大点' };

function button(op, label, disabled = false) {
  return `<button type="button" class="btn small" data-action="history" data-op="${op}" style="min-block-size:44px;min-inline-size:0;white-space:normal"${disabled ? ' disabled' : ''}>${label}</button>`;
}

export function historyView(s, esc, branch, mode) {
  const jewel = s.historyJewel;
  const equipped = jewel?.branch;
  const status = equipped ? `已镶嵌 · ${slots.find(slot => slot.branch === equipped).label} · ${HISTORY_MODES[jewel.mode]}` : jewel ? '未镶嵌' : '未生成';
  const header = `<details id="history-panel" class="panel bench-panel" style="overflow-wrap:anywhere;line-height:1.7">
    <summary>历史珠宝 · ${esc(status)}${jewel ? ` · 种子 ${esc(String(jewel.seed))}` : ''}</summary>
    <p>仅可持有一枚。镶嵌到任一已点亮的星盘插槽，改造附近天赋，不占普通珠宝位。</p>`;
  const roll = button('roll', `${jewel ? '重抽' : '生成'} · 10 混沌石`, s.currency.chaos < 10);
  const costHint = s.currency.chaos < 10 ? `<p>还差 ${10 - s.currency.chaos} 枚混沌石。</p>` : '';
  if (!jewel) return `${header}<div class="bench-actions">${roll}</div>${costHint}</details>`;

  const unlocked = id => socketUnlocked(s, id);
  const slot = slots.find(x => x.branch === branch) || slots.find(x => x.branch === equipped)
    || slots.find(x => unlocked(x.branch)) || slots.find(x => x.branch === s.classId) || slots[0];
  const modes = Object.entries(HISTORY_MODES);
  const selected = modes.find(([id]) => id === mode || (!mode && id === jewel.mode))?.[0] || modes[0][0];
  const current = equipped === slot.branch && selected === jewel.mode;
  const { reason, rows, bonus } = historyPreview(s, slot.branch, selected);
  const picker = (id, label, options, value) => `<label style="flex:1 1 12rem;min-inline-size:0">${label}
    <select class="select" id="history-${id}" style="inline-size:100%;min-inline-size:0;min-block-size:44px">
      ${options.map(([key, text]) => `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(text)}</option>`).join('')}
    </select></label>`;
  const branches = slots.map(x => [x.branch, `${x.label}${unlocked(x.branch) ? '' : '（未点亮）'}`]);
  return `${header}
    <div class="bench-actions">
      ${picker('branch', '预览插槽', branches, slot.branch)}
      ${picker('mode', '改造方式', modes, selected)}
    </div>
    <p aria-live="polite"><strong class="gold">${current ? '当前效果' : '效果预览'} · 已点亮 ${rows.filter(r => r.active).length}/${rows.length}</strong>
      ${bonus ? `<br>${esc(bonus)}` : ''}${reason ? `<br>${esc(reason)}` : ''}</p>
    <div class="bench-actions">
      ${current ? '' : button('equip', equipped ? '应用改造' : '镶嵌珠宝', !!reason)}
      ${equipped ? button('remove', '拆除珠宝') : roll}
    </div>
    ${equipped ? '<p>切换插槽或流派后，点击「应用改造」生效。仅重抽前需要拆除。</p>' : `<p>重抽会替换当前种子。</p>${costHint}`}
    <div style="padding-inline:14px;font-size:13px">
      ${rows.map(({ name, pobId, kind, active, before, after }) => `<div style="padding-block:8px;border-block-start:1px solid var(--line)">
        <strong class="${active ? 'gold' : 'muted'}">${esc(name)} #${pobId} · ${kinds[kind]} · ${active ? '已点亮' : '未点亮'}</strong><br>
        <span class="muted">原：${esc(before)}</span><br>改：${esc(after)}
      </div>`).join('')}
    </div>
  </details>`;
}
