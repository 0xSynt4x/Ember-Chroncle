import {enemyDefense} from '../combat/defense.mjs';

const TYPES=[['fire','火焰','fireResistance'],['cold','冰霜','coldResistance'],['lightning','闪电','lightningResistance'],['chaos','混沌','chaosResistance']];
const number=value=>Number.isFinite(value)?value:0;
const pct=value=>`${+(number(value)*100).toFixed(2)}%`;
const damage=value=>Number.isFinite(value)?`${Math.round(value*100)/100}`:'—';

export function mitigationText(s){
  const describe=(label,entry)=>{
    if(!entry||!Number.isFinite(entry.raw)||!Number.isFinite(entry.mitigated))return `${label}：—`;
    const saved=entry.raw-entry.mitigated;
    const rate=entry.raw>0?pct(Math.abs(saved)/entry.raw):'0%';
    const amount=Number.isFinite(entry.amount)?`，实际扣血 ${damage(entry.amount)}`:'';
    return `${label}：${damage(entry.raw)} → ${damage(entry.mitigated)}，${saved<0?'增伤':'减免'} ${rate}${amount}`;
  };
  return [describe('最近直击',s?.lastHit),describe('持续伤害',s?.lastDot),describe('最近承伤',s?.lastWound)].join('；');
}

export function defenseRows(s,stats){
  const enemy=enemyDefense(s,s.enemy,stats,0,true);
  const rows=TYPES.map(([type,label,key])=>`<div style="display:flex;justify-content:space-between;gap:8px"><span>${label}抗性</span><strong>${pct(stats[key])}</strong><span class="muted">敌方 ${pct(Math.min(.75,enemy.resistance[type]))}${enemy.resistance[type]>.75?'（超上限）':''}</span></div>`).join('');
  return rows+`<div style="display:flex;justify-content:space-between;gap:8px"><span>物理减伤</span><strong>${pct(stats.reduction)}</strong><span class="muted">敌方 ${pct(enemy.physicalReduction)} + 护甲 ${Math.round(enemy.monsterArmour||0)}</span></div>
    <div>法术压制 ${pct(stats.suppression)}</div>`;
}
export function defenseView(s,stats){
  return `<details class="guide" id="defense-panel">
    <summary style="cursor:pointer;color:var(--gold)" data-tip="首领元素抗 40% · 混沌抗 25% · 敌方含曝露/诅咒减抗，不含穿透">敌方防御</summary>
    <div id="defense-rows" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:8px;padding:10px;border:1px solid #423929;background:#14171c;line-height:1.6;font-size:12px">${defenseRows(s,stats)}</div>
    <div class="muted">${stats.chaosImmune?'空壳 · 混沌免疫':''}</div>
    <p id="defense-recent">${mitigationText(s)}</p>
  </details>`;
}
