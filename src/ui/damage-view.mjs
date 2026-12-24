const names={physical:'物理',lightning:'闪电',cold:'冰霜',fire:'火焰',chaos:'混沌'};
const colors={physical:'#ddd2b9',lightning:'#eacb67',cold:'#8cd4f4',fire:'#ee9979',chaos:'#caa1ea'};
const fmt=value=>+value.toFixed(2);
export function damageView(stats){
  const total=stats.typedDamage;
  const composition=Object.entries(names).map(([type,name])=>{
    const amount=stats.damageParts[type];
    return `<span style="color:${colors[type]}">${name} ${fmt(amount)} · ${total?fmt(amount*100/total):0}%</span>`;
  }).join('');
  const paths=stats.hitPaths.filter(p=>p.path.length>1).map(({path,amount,gain})=>`<li>${gain?'额外获得':'转化'} · ${path.map(t=>names[t]).join(' → ')}　<b>${fmt(amount)}</b></li>`).join('');
  return `<details class="guide" id="damage-paths"><summary style="cursor:pointer;color:var(--gold)">直击来源 · 基础伤害 ${fmt(total)}</summary><div style="display:flex;gap:8px 18px;flex-wrap:wrap;margin:10px 0">${composition}</div><p>分量包含来源和目标的增伤，不含技能倍率、暴击及敌人减免。转化会扣除来源，额外获得不会。</p>${paths?`<ul>${paths}</ul>`:'<p>当前没有发生转化或额外获得。</p>'}<p>天赋搜索「转为」或「额外获得」可查找路线。技能先转化，再由辅助与天赋处理余量。每种加成在同一条路径上只计算一次。</p></details>`;
}
