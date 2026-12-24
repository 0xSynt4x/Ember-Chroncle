import {TRIGGERS} from '../skills/triggers.mjs';
import {SUPPORTS} from '../skills/skill-data.mjs';
const nameOf=id=>TRIGGERS.find(t=>t.id===id)?.name??id;
const sourceGem=id=>SUPPORTS.find(g=>g.mechanic?.type==='trigger'&&g.mechanic.id===id);
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
function activeSources(s,access,stats){
  const mechanics=stats?.mechanicAccess;
  const order=mechanics?.triggerOrder??s.triggers?.active??[];
  const blocked=mechanics?.blockedTriggers??[];
  return {order,blocked,has:id=>access?.[id]===true||order.includes(id)||blocked.includes(id)};
}
export function triggerText(s){
  const {active=[],ready={},counts={},last,failure}=s.triggers??{};
  const now=s.elapsed??0;
  const lines=active.map((id,i)=>{
    const left=Math.ceil(((ready[id]??0)-now)*10)/10;
    return (i+1)+'. '+nameOf(id)+' · '+(left>0?'冷却 '+left+' 秒':'就绪')+' · 成功 '+(counts[id]??0)+' 次';
  });
  if(!lines.length)lines.push('当前没有有效触发来源');
  const age=at=>Math.floor(now-at)+' 秒前';
  if(last)lines.push('最近成功：'+nameOf(last.id)+'（'+age(last.at)+'）');
  if(failure)lines.push('最近失败：'+nameOf(failure.id)+' · '+failure.reason+'（'+age(failure.at)+'）');
  return lines.join('\n');
}
export function triggerView(s,access={},stats={}){
  const {order,blocked,has}=activeSources(s,access,stats);
  const status=esc(triggerText(s));
  const cards=TRIGGERS.map(({id,name,desc,event,cost,cooldown})=>{
    const actualCooldown=cooldown/(1+(stats.globalCooldownRecovery??0));
    const position=order.indexOf(id),isActive=position>=0;
    const gem=sourceGem(id);
    const runtime=isActive?(position+1)+' · 按「'+event+'」自动触发'
      :blocked.includes(id)?'来源有效，但超出本作两项触发容量，等待前序来源移除'
        :has(id)?'来源有效 · '+event+' 时等待触发':'未连接'+(gem?.name??'对应触发辅助');
    const readyAt=s.triggers?.ready?.[id]??0;
    const remaining=Math.max(0,readyAt-(s.elapsed??0));
    const activity=isActive?' · '+(remaining?'冷却 '+Math.ceil(remaining*10)/10+' 秒':'就绪')+' · 成功 '+(s.triggers?.counts?.[id]??0)+' 次':'';
    return '<article style="display:flex;flex-direction:column;gap:6px;min-width:0;padding:12px;border:1px solid '+(isActive?'#96784c':'#423929')+';background:#14171c;line-height:1.6;font-size:12px">'+
      '<strong style="font-size:15px;color:var(--gold)">'+(isActive?(position+1)+'. ':'')+esc(name)+'</strong>'+ 
      '<div>'+esc(event)+'：'+esc(desc)+'</div>'+ 
      '<div class="muted">来源：'+esc(gem?.name??'对应触发辅助')+' · '+esc(runtime)+esc(activity)+'</div>'+ 
      '<div class="muted" style="margin-top:auto">魔力 '+cost+' · 冷却 '+Math.round(actualCooldown*100)/100+' 秒</div>'+ 
      '</article>';
  }).join('');
  const sequence=order.map(nameOf).join(' → ');
  return '<details class="guide" id="trigger-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">触发技 · '+order.length+'/2 自动运行'+(sequence?' · '+esc(sequence):'')+'</summary>'+ 
    '<p id="trigger-status" style="white-space:pre-line;overflow-wrap:anywhere;font-variant-numeric:tabular-nums">'+status+'</p>'+ 
    '<p>有效触发辅助按稳定来源顺序取前两项；来源移除或失效后，后续来源自动补位。每项只响应列出的事件，单独检查冷却和魔力，不会连锁触发。当前两项上限是本作规则。</p>'+ 
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">'+cards+'</div>'+ 
    '</details>';
}
