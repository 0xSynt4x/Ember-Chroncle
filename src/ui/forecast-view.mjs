import {ZONES} from '../core/data.mjs';
import {SALVAGE_MODES} from '../core/engine.mjs';

const metrics=[['kills','击杀'],['xp','经验'],['gold','金币'],['currency','通货'],['drops','掉落'],['deaths','死亡']];
const fmt=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format;
const control='min-height:44px;min-width:0;max-width:100%';
const row='border-top:1px solid var(--line);padding-block:8px';

function planRow(plan,i,locked,esc){
  const zone=plan.riftTier?`裂隙 ${fmt(plan.riftTier)} 层`:ZONES[plan.zoneId]?.name??'未知区域';
  const auto=[plan.autoAdvance&&'推进',plan.autoMaps&&'开图',plan.autoFlask&&'喝药'].filter(Boolean);
  const salvage=SALVAGE_MODES.find(([key])=>key===plan.autoSalvage)?.[1];
  if(salvage&&plan.autoSalvage!=='off')auto.push(salvage);
  const strategy=plan.strategy?.enabled?`策略 ${fmt(plan.strategy.rules.length)} 条`:'策略关闭';
  const button=(action,label,disabled)=>`<button type="button" class="btn small" style="${control}" data-action="forecast-${action}" data-id="${i}" aria-label="${label}第 ${i+1} 套方案"${disabled?' disabled':''}>${label}</button>`;
  return `<div style="${row};display:flex;flex-wrap:wrap;align-items:center;gap:6px">
    <div style="flex:1 1 16em;min-width:0"><strong class="gold">${esc(String(plan.name))}</strong> · ${esc(zone)}
      <div class="muted">${auto.length?'自动：'+esc(auto.join('、')):'自动操作关闭'} · ${strategy}</div></div>
    ${button('load','载入',locked)}${button('remove','移除')}
  </div>`;
}

function reportView(r,esc){
  const boss=r.bossSeconds==null?'暂无完整首领击杀样本':`完整首领战 ${fmt(r.bosses)} 次 · 平均耗时 ${fmt(r.bossSeconds)} 秒`;
  return `<section style="${row};min-width:0">
    <strong class="gold">${esc(String(r.name))}</strong>
    <div>${boss}</div>
    ${r.stopped?`<div class="gold">${fmt(r.stopped)}/3 组提前停止，长期收益可能偏差较大。</div>`:''}
    <div style="display:grid;grid-template-columns:3em minmax(0,1.4fr) minmax(0,1fr);gap:5px;text-align:end;font-variant-numeric:tabular-nums">
      <span></span><span class="muted">1 小时 · 范围</span><span class="muted">8 小时</span>
      ${metrics.map(([key,label])=>`<span style="text-align:start">${label}</span>
        <div>${fmt(r.hour[key])}<div class="muted">${fmt(r.low[key])}–${fmt(r.high[key])}</div></div>
        <span>${fmt(r.eight[key])}</span>`).join('')}
    </div>
  </section>`;
}

export function forecastView(s,esc,reports=[]){
  const plans=(s.idlePlans??[]).slice(0,4);
  const locked=!!(s.activeMap||s.expedition?.run);
  const disabled=locked||plans.length===4?' disabled':'';
  const results=locked?reports.slice(0,1):reports;
  return `<details id="forecast-panel" class="panel bench-panel" style="min-width:0;overflow-wrap:anywhere"${results.length?' open':''}>
    <summary>挂机预测 · 已存 ${plans.length}/4 套方案</summary>
    <p>${locked?'地图或远征中只能预测当前状态，结束后才能保存或载入方案。':'方案记录区域、自动操作和战斗策略。载入会替换这些设置。'}${plans.length===4?' 方案已满，移除一套后可再保存。':''}</p>
    <div class="bench-actions">
      <input id="forecast-name" class="select" type="text" maxlength="24" aria-label="方案名称" placeholder="方案名称" style="${control};flex:1 1 10em"${disabled}>
      <button type="button" class="btn" style="${control}" data-action="forecast-save"${disabled}>保存当前方案</button>
      <button type="button" class="btn primary" style="${control}" data-action="forecast-run">${locked||!plans.length?'预测当前':'预测当前及全部方案'}</button>
    </div>
    <div style="padding:0 14px;font-size:13px;line-height:1.65">${plans.map((plan,i)=>planRow(plan,i,locked,esc)).join('')}</div>
    <p>每套用角色副本模拟 3 组，每组 300 秒，折算 1 小时和 8 小时。范围为三组小时估值的最低与最高值，提前暂停后不再累加。升级、换区和稀有掉落可能让长期结果偏离。</p>
    <p>通货为各类净增总数，掉落为分解前装备数。仅预测，不发奖励，不消耗角色资源。</p>
    <div role="status" style="padding:0 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:0 16px;font-size:13px;line-height:1.6">${results.map(r=>reportView(r,esc)).join('')}</div>
  </details>`;
}
