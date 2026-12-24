import {runeCapacity,runeClock} from '../skills/runes.mjs';
const modes={off:'无有效符阵来源',trap:'流光陷阱',mine:'星核地雷'};
const seconds=n=>Math.max(0,n).toFixed(2)+' 秒';
const factor=(gem,percent)=>+(percent*(gem?.multiplier??1)).toFixed(2)+'%';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function selectedMode(s,access,stats){
  return stats?.mechanicAccess?.runes?.active??access?.active??s.runes?.mode??'off';
}
export function runeText(s,stats={}){
  const mode=stats?.mechanicAccess?.runes?.active??s.runes.mode;
  const {stock,regen,hits,chains,damage}=s.runes;
  const {timer=0,placed=0,remaining=0,detonation=0}=s.enemy?.rune??{};
  const capacity=runeCapacity(mode,stats);
  const {gem,throwSpeed,regenSpeed,detonationSpeed}=runeClock(mode,stats,s);
  const chainClock=mode==='mine'?{detonationSpeed}:runeClock('mine',stats,s);
  const lines=[(modes[mode]||'无有效符阵来源')+' · 储量 '+stock+'/'+capacity];
  if(mode==='off'&&remaining>0){
    lines.push('停止新布置 · 已部署星核地雷连锁剩余 '+remaining+' 段 · '+seconds((.25-detonation)/chainClock.detonationSpeed)+'后释放下一段');
  }
  if(mode!=='off'){
    lines[0]+=stock===capacity?' · 已满':' · '+seconds((1.5-regen)/regenSpeed)+'后回复 1 枚';
    if(gem)lines.push('宝石 '+gem.level+' 级 · 伤害为 1 级的 '+factor(gem,100));
    if(!s.enemy)lines.push('等待目标');
    else if(remaining>0)lines.push('连锁剩余 '+remaining+' 次 · '+seconds((.25-detonation)/detonationSpeed)+'后释放');
    else{
      const next=stock?seconds((.5-timer)/throwSpeed)+'后布置':'等待储量回复';
      lines.push(mode==='mine'?'已布置 '+placed+'/3 · '+next:next);
    }
  }
  lines.push('累计命中 '+hits+' 次 · 连锁 '+chains+' 次 · 伤害 '+Math.round(damage));
  return lines.join('\n');
}
export function runeView(s,access={},stats={}){
  const mechanics=stats?.mechanicAccess?.runes;
  const order=mechanics?.order??access?.order??[];
  const selected=selectedMode(s,access,stats);
  const status=esc(runeText(s,stats));
  const sources=stats?.mechanicAccess?.sources??[];
  const cards=['trap','mine'].map(id=>{
    const position=order.indexOf(id),active=selected===id,available=position>=0||access?.[id]===true;
    const source=sources.find(entry=>entry.type==='rune'&&entry.id===id);
    const label=modes[id];
    const state=active?'当前通道 · 自动运行'
      :position>=0?'有效来源，但符阵共用单通道，等待前序来源失效'
        :available?'有效来源 · 等待符阵通道':'没有有效来源';
    const clock=runeClock(id,stats,s);
    const detail=id==='trap'
      ?'每 '+seconds(.5/clock.throwSpeed)+'布置；储量上限 '+runeCapacity(id,stats)+'，每 '+seconds(1.5/clock.regenSpeed)+'回复。每次造成主技能基础直击伤害的 '+factor(clock.gem,45)+'。'
      :'每 '+seconds(.5/clock.throwSpeed)+'布置；最多布置 3 枚后依次引爆，每次造成主技能基础直击伤害的 '+[40,65,90].map(n=>factor(clock.gem,n)).join('、')+'。';
    return '<article style="display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid '+(active?'#96784c':'#423929')+';background:#14171c;line-height:1.6;font-size:12px">'+
      '<strong style="font-size:15px;color:var(--gold)">'+esc(label)+'</strong>'+ 
      '<div class="muted">来源：'+esc(source?.name??(id==='trap'?'流光陷阱辅助':'星核地雷辅助或星语传奇'))+' · '+esc(state)+'</div>'+ 
      '<div>'+detail+'</div>'+ 
      '</article>';
  }).join('');
  const sequence=order.map(id=>modes[id]).join(' → ');
  return '<details class="guide" id="rune-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">符阵 · '+esc(modes[selected]||'无有效来源')+(sequence?' · 来源顺序 '+esc(sequence):'')+'</summary>'+ 
    '<p id="rune-status" style="white-space:pre-line;overflow-wrap:anywhere;font-variant-numeric:tabular-nums">'+status+'</p>'+ 
    '<p>符阵由有效辅助或装备来源自动决定，不需要再切换模式。陷阱与地雷共用一个本作符阵通道；多个来源按稳定顺序使用一个，其余来源显示等待原因。来源失效后停止新布置；已进入三段连锁的地雷仍按部署时生命周期继续引爆完毕，不返还已消耗储量。</p>'+ 
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">'+cards+'</div>'+ 
    '<p>符阵不消耗魔力，也不触发其他技能。</p>'+ 
    '</details>';
}
