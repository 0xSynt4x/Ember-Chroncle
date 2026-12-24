import {SLOTS,TREE_NODES,SKILLS} from '../core/data.mjs';
import {getStats,isRingSlot,passivePoints,perform,survivalReport} from '../core/engine.mjs';

const fmt=n=>String(+n.toFixed(2));
const pct=n=>`${fmt(n*100)}%`;
function delta(n){
  if(Math.abs(n)<1e-8)return '<span class="muted">持平</span>';
  return `<strong class="${n>0?'positive':'red'}">${n>0?'+':'−'}${Math.abs(n)<.005?'不足 0.01':fmt(Math.abs(n))}</strong>`;
}

function weakness(s,r){
  if(!s.equipment.weapon)return '主手空缺，直击参考 DPS 为 0，先装备主手。';
  const gaps=[];
  if(r.hitChance<.95)gaps.push(`命中率 ${pct(r.hitChance)}，可补命中值`);
  const low=Math.min(r.fireResistance,r.coldResistance,r.lightningResistance);
  const types=['火','冰','雷'].filter((_,i)=>[r.fireResistance,r.coldResistance,r.lightningResistance][i]===low);
  if(low<r.resistCap)gaps.push(`${types.join('、')}抗 ${pct(low)}，上限 ${pct(r.resistCap)}`);
  if(s.zoneId>=6&&!r.chaosImmune&&r.chaosResistance<.75)gaps.push(`本区有混沌伤害，混沌抗性 ${pct(r.chaosResistance)}`);
  return gaps.length?gaps.join('；')+'。':'命中与本区抗性暂无明显缺口。';
}

export function upgradeView(s,esc){
  const base=structuredClone(s),stats=getStats(base),ehp=survivalReport(base,stats).ehp;
  const gear=[],talents=[],points=passivePoints(base);
  function compare(list,label,action,payload){
    const copy=structuredClone(base);
    if(!perform(copy,action,payload).ok)return;
    const after=getStats(copy),notes=[];
    if(copy.skillId!==base.skillId)notes.push(`主技能改为${SKILLS.find(x=>x.id===copy.skillId).name}`);
    if(copy.supports.join()!==base.supports.join())notes.push('辅助组合改变');
    list.push({label,notes:notes.join(' · '),dps:after.dps-stats.dps,hp:survivalReport(copy,after).ehp-ehp});
  }
  for(const item of base.inventory){
    for(const slot of isRingSlot(item.slot)?['ring1','ring2']:[item.slot]){
      compare(gear,`${SLOTS.find(x=>x.id===slot).name} · ${item.name}（物等 ${item.level}）`,'equip',{id:item.id,slot});
    }
  }
  if(points){
    const lit=new Set(base.allocated);
    for(const node of TREE_NODES)if(!lit.has(node.id)&&node.connections.some(id=>lit.has(id)))
      compare(talents,`天赋 · ${node.name}`,'allocate',{nodeId:node.id});
  }
  const all=[...gear,...talents];
  function best(key,other){
    return all.filter(x=>x[key]>0&&x[other]>=0).sort((a,b)=>b[key]-a[key]||b[other]-a[other])[0];
  }
  const damage=best('dps','hp'),tank=best('hp','dps');
  function row(x,title=''){
    return `<div style="padding-block:8px;border-block-start:1px solid var(--line)">
      ${title?`<strong class="gold">${title} · </strong>`:''}${esc(x.label)}
      <div style="display:flex;flex-wrap:wrap;gap:2px 16px"><span>DPS ${delta(x.dps)}</span><span>平均有效生命 ${delta(x.hp)}</span></div>
      ${x.notes?`<div class="gold">${esc(x.notes)}</div>`:''}</div>`;
  }
  function group(label,items,empty){
    return items.length?`<details><summary style="cursor:pointer;padding-block:10px">${label} · ${items.length} 种</summary>${items.map(x=>row(x)).join('')}</details>`:`<div class="muted">${empty}</div>`;
  }
  return `<div style="min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums;line-height:1.7">
    <div>直击参考 DPS <b>${fmt(stats.dps)}</b>　平均有效生命 <b>${fmt(ehp)}</b></div>
    <p><strong class="gold">构筑短板</strong> · ${weakness(base,stats)}</p>
    <h3>推荐升级</h3>
    <p class="muted">每次只换一件或点一处。推荐取另一项不降时的最大增幅，不计持续伤害。仅预览，不花点。</p>
    ${damage?row(damage,damage===tank?'攻防兼顾':'提升直击'):''}
    ${tank&&tank!==damage?row(tank,'提升生存'):''}
    ${!damage&&!tank?'暂无能让一项提升、另一项不降的方案。':''}
    ${group('行囊换装',gear,'行囊中暂无可装备的物品。')}
    ${group('相邻天赋',talents,points?'暂无可点亮的相邻天赋。':'没有剩余天赋点。')}
  </div>`;
}
