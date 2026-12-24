const types = {physical:'物理', fire:'火焰', cold:'冰霜', lightning:'闪电', chaos:'混沌'};
const fmt = new Intl.NumberFormat('zh-CN', {maximumFractionDigits:2}).format;
const percent = new Intl.NumberFormat('zh-CN', {style:'percent', maximumFractionDigits:2}).format;
const threshold = value => value === Infinity ? '免疫' : fmt(value);

function stats(entries) {
  return `<div style="display:flex;flex-wrap:wrap;gap:0 1em">${entries.map(([label, value]) =>
    `<span><span class="muted">${label}</span> ${value}</span>`).join('')}</div>`;
}

function lastDeath(d, esc) {
  if (!d) return '<span class="muted">暂无死亡记录</span>';
  return `<strong class="red">上次致死一击 · ${d.heavy ? '重击' : '普通攻击'}</strong> · 第 ${fmt(d.at)} 秒
    <div>${esc(d.area)} · ${esc(d.enemy)}</div>
    <div>原始伤害 ${fmt(d.raw)} → 减免后 ${fmt(d.mitigated)}</div>
    ${stats([['护盾吸收', fmt(d.absorbed)], ['魔力分担', fmt(d.diverted)], ['受击前生命', fmt(d.hp)]])}`;
}

export function survivalReportView(r, esc) {
  return `<details id="life-report" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere">
    <summary style="min-block-size:44px">生存报告 · 防御、回复与致死一击</summary>
    <div id="life-values" style="display:grid;gap:10px;padding:0 14px 14px;line-height:1.8;font-variant-numeric:tabular-nums">
      <section>
        <strong class="gold">平均有效生命 ${threshold(r.ehp)}</strong>
        <div class="muted">按当前区域普通敌人的混合伤害估算，资源全满，计入闪避和格挡。</div>
        ${stats([['闪避', percent(r.evasion)], ['攻击格挡', percent(r.block)], ['法术格挡', percent(r.spellBlock)]])}
      </section>
      <section>
        <strong>单系致死阈值</strong>
        ${stats(Object.entries(types).map(([key, label]) => [label, threshold(r.limits[key])]))}
        <div class="muted">资源全满时，一击致死所需的原始伤害。不计随机和临时效果。</div>
      </section>
      <section>
        <strong>生命再生 ${fmt(r.regen)} / 秒</strong>
        <div>记录 ${fmt(r.seconds)} 秒 · 累计偷取实得：生命 ${fmt(r.lifeLeech)}，魔力 ${fmt(r.manaLeech)} · 点燃回复 ${fmt(r.igniteRecovery)}</div>
        <div>使用药剂 ${fmt(r.flasks)} 次 · 持续效果覆盖率 ${percent(r.coverage)}</div>
        <div class="muted">覆盖率按药效持续时间占比计算，瞬回药剂只计次数。</div>
      </section>
      <section style="border-top:1px solid var(--line);padding-top:8px">${lastDeath(r.death, esc)}</section>
    </div>
  </details>`;
}
