import {enemyDefense,TACTICS} from '../combat/defense.mjs';
import {SUPPORTS} from '../skills/skill-data.mjs';

const TYPES=[['fire','火焰','fireResistance'],['cold','冰霜','coldResistance'],['lightning','闪电','lightningResistance'],['chaos','混沌','chaosResistance']];
const number=value=>Number.isFinite(value)?value:0;
const pct=value=>`${+(number(value)*100).toFixed(2)}%`;
const damage=value=>Number.isFinite(value)?`${Math.round(value*100)/100}`:'—';

export function mitigationText(s){
  const describe=(label,entry)=>{
    if(!entry||!Number.isFinite(entry.raw)||!Number.isFinite(entry.mitigated))return `${label}：暂无记录`;
    const saved=entry.raw-entry.mitigated;
    const rate=entry.raw>0?pct(Math.abs(saved)/entry.raw):'0%';
    const amount=Number.isFinite(entry.amount)?`，实际扣血 ${damage(entry.amount)}`:'';
    return `${label}：${damage(entry.raw)} → ${damage(entry.mitigated)}，${saved<0?'增伤':'减免'} ${rate}${amount}`;
  };
  return [describe('最近直击',s?.lastHit),describe('持续伤害',s?.lastDot),describe('最近承伤',s?.lastWound)].join('；');
}

export function defenseRows(s,stats){
  const enemy=enemyDefense(s,s.enemy,stats);
  const rows=TYPES.map(([type,label,key])=>`<div style="display:flex;justify-content:space-between;gap:8px"><span>${label}抗性</span><strong>${pct(stats[key])}</strong><span class="muted">敌方 ${pct(enemy.resistance[type])}</span></div>`).join('');
  return rows+`<div style="display:flex;justify-content:space-between;gap:8px"><span>物理减伤</span><strong>${pct(stats.reduction)}</strong><span class="muted">敌方 ${pct(enemy.physicalReduction)}</span></div>
    <div>法术压制 ${pct(stats.suppression)} · 压制成功时法术伤害减半</div>`;
}
export function defenseView(s,stats,access={}){
  const selected=s.counter;
  const tactics=TACTICS.map(({id,name,desc})=>{
    const active=id===selected;
    const unlocked=id==='normal'||access[id]!==false;
    const source=SUPPORTS.find(g=>g.mechanic?.type==='counter'&&g.mechanic.id===id);
    return `<article style="display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid ${active?'#96784c':'#423929'};background:#14171c;line-height:1.6;font-size:12px">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong style="font-size:15px;color:var(--gold)">${name}</strong>${active||unlocked?`<button type="button" class="btn small ${active?'primary':''}" data-action="counter" data-id="${id}" aria-label="选择${name}" aria-pressed="${active}">${active?'已选中':'选择'}</button>`:`<span class="muted">${name}需连接<a href="#socket-panel">${source?.name??'对应战术辅助'}</a>或装备王命传奇</span>`}</div>
      <div>${desc}</div>
    </article>`;
  }).join('');
  return `<details class="guide" id="defense-panel">
    <summary style="cursor:pointer;color:var(--gold)">防御与反制 · ${TACTICS.find(x=>x.id===selected)?.name}</summary>
    <p>透锋需连接透锋战术辅助，揭弱需连接揭弱战术辅助，碎甲需连接碎甲战术辅助；装备王命传奇也可解锁这三种反制。敌方数值含曝露和碎甲，不含仅直击生效的穿透。第 7 区起敌人有 10% 混沌伤害；第 9 区起首领还会穿透 5% 对应元素抗性。</p>
    <div id="defense-rows" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;padding:10px;border:1px solid #423929;background:#14171c;line-height:1.6;font-size:12px">${defenseRows(s,stats)}</div>
    <div class="muted">${stats.chaosImmune?'空壳 · 混沌免疫':'混沌抗性来自一半通用抗性与每点智慧 0.1%，上限 75%。'}</div>
    <p id="defense-recent">${mitigationText(s)}</p>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">${tactics}</div>
  </details>`;
}
