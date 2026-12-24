const types = {physical:'物理', fire:'火焰', cold:'冰霜', lightning:'闪电', chaos:'混沌'};
const number = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:2});

function picker(id, label, choices, current) {
  return `<label class="muted" style="display:grid;gap:4px;flex:1 1 7rem;min-width:0">${label}
    <select id="dummy-${id}" class="select" style="width:100%;min-width:0;min-height:44px">
      ${choices.map(([value, text]) => `<option value="${value}"${value === current ? ' selected' : ''}>${text}</option>`).join('')}
    </select></label>`;
}

function result(r) {
  const fmt = number.format;
  return `<div class="muted">上次测试 · ${fmt(r.seconds)} 秒 · ${r.boss ? '首领' : '普通'}木桩 · ${r.full ? '满层' : '冷'}起手</div>
    <strong class="gold">平均 DPS ${fmt(r.dps)}</strong>　总伤害 ${fmt(r.total)}
    <div>直击 ${fmt(r.direct)}　持续伤害 ${fmt(r.dot)}</div>
    <div class="muted">其中主技能暴击伤害 ${fmt(r.crit)}（已计入总伤害）</div>
    <div>主技能因资源不足等待 ${fmt(r.starved)} 秒</div>
    <div style="display:flex;flex-wrap:wrap;gap:0 1em;margin-top:6px">
      ${Object.entries(types).map(([key, name]) => `<span><span class="muted">${name}</span> ${fmt(r.parts[key])}</span>`).join('')}
    </div>`;
}

export function dummyView(report = null) {
  return `<details id="dummy-panel" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere"${report ? ' open' : ''}>
    <summary>木桩测试${report ? ` · DPS ${number.format(report.dps)}` : ''}</summary>
    <p>按当前区域防御测试。木桩不反击、不死亡，无法触发受击或击杀效果。满层仅预充已启用的三色球与专注，之后正常消耗。</p>
    <div class="bench-actions" style="align-items:end">
      ${picker('seconds', '时长', [10,30,60].map(s => [s, `${s} 秒`]), report?.seconds ?? 30)}
      ${picker('target', '目标', [['normal','普通木桩'],['boss','首领木桩']], report?.boss ? 'boss' : 'normal')}
      ${picker('start', '起手', [['cold','冷起手'],['full','满层起手']], report?.full ? 'full' : 'cold')}
      <button type="button" class="btn primary" data-action="dummy" style="min-height:44px">开始测试</button>
    </div>
    <div id="dummy-result" role="status" style="padding:0 14px 14px;line-height:1.8;font-variant-numeric:tabular-nums">
      ${report ? result(report) : '<span class="muted">测试后可查看平均 DPS、伤害构成和资源不足时长。</span>'}
    </div>
  </details>`;
}
