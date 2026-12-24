import {CURSES,curseGemText,curseDuration} from '../skills/curses.mjs';
import {SUPPORTS} from '../skills/skill-data.mjs';
const selectedCurses=s=>(s.curses??[]).map(id=>CURSES.find(c=>c.id===id)).filter(Boolean);
const sourceGem=id=>SUPPORTS.find(g=>g.mechanic?.type==='curse'&&g.mechanic.id===id);
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
export function curseText(s){
  const active=selectedCurses(s);
  if(!s.enemy)return active.length?'诅咒来源有效 · 等待主技能命中':'当前没有诅咒或印记效果';
  const {name='当前目标',isBoss,curseUntil=0,lastingHex}=s.enemy;
  const present=active.filter(c=>c.mark?curseUntil>s.elapsed:lastingHex||curseUntil>s.elapsed);
  if(!present.length)return name+' · 等待主技能命中施加诅咒或印记';
  const label=c=>lastingHex&&!c.mark?'持续至战斗结束':'剩余 '+Math.ceil((curseUntil-s.elapsed)*10)/10+' 秒';
  return name+' · '+present.map(c=>c.name+(isBoss?(c.mark?'（全效）':'（半效）'):'')+'（'+label(c)+'）').join('、');
}
function sources(access,stats){
  const mechanics=stats?.mechanicAccess;
  const active=mechanics?.curseOrder??CURSES.filter(c=>access?.[c.id]).map(c=>c.id);
  const blocked=mechanics?.blockedCurses??[];
  return {active,blocked,known:id=>access?.[id]===true||active.includes(id)||blocked.includes(id)};
}
export function curseView(s,access={},stats={}){
  const current=selectedCurses(s);
  const {active,blocked,known}=sources(access,stats);
  const duration=+curseDuration(stats).toFixed(2);
  const status=esc(curseText(s));
  const cards=CURSES.map(({id,name,mark})=>{
    const order=active.indexOf(id),enabled=order>=0,isBlocked=blocked.includes(id);
    const gem=sourceGem(id);
    const runtime=enabled?(order+1)+' · 主技能命中时自动施加'
      :isBlocked?(mark?'来源有效，但最多保留一个 mark 类诅咒':'来源有效，但目标侧两个效果位已由前序来源占用')
        :known(id)?'来源有效，等待目标侧容量':'未连接'+(gem?.name??'对应诅咒辅助');
    const applied=current.some(c=>c.id===id);
    return '<article style="display:flex;flex-direction:column;gap:6px;min-width:0;padding:12px;border:1px solid '+(enabled?'#96784c':'#423929')+';background:#14171c;line-height:1.6;font-size:12px">'+
      '<strong style="font-size:15px;color:var(--gold)">'+(enabled?(order+1)+'. ':'')+esc(name)+'</strong>'+ 
      '<div>'+esc(curseGemText(s,id,stats))+'</div>'+ 
      '<div class="muted">来源：'+esc(gem?.name??'对应诅咒辅助')+' · '+esc(runtime)+(applied?' · 当前目标已有该效果':'')+'</div>'+ 
      '<div class="muted" style="margin-top:auto">'+(mark?'mark 类诅咒 · 对首领全效':'诅咒 · 对首领效果减半')+'</div>'+ 
      '</article>';
  }).join('');
  const sourceSummary=active.map(id=>CURSES.find(c=>c.id===id)?.name).filter(Boolean).join(' → ');
  return '<details class="guide" id="curse-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">诅咒与印记 · '+active.length+'/2 来源自动施加'+(sourceSummary?' · '+esc(sourceSummary):'')+'</summary>'+ 
    '<p id="curse-status" style="overflow-wrap:anywhere;font-variant-numeric:tabular-nums">'+status+'</p>'+ 
    '<p>有效诅咒辅助会随主技能命中自动施加对应效果，不需要再选择一次。目标侧共用两个效果位，最多一个 mark 类诅咒；超过容量的来源按装备、孔位和天赋顺序等待。来源消失后停止新施加，目标已有的限时效果按剩余时间结束。</p>'+ 
    '<p>'+(stats.hexMaster?'咒术持续至战斗结束，印记持续 '+duration+' 秒。诅咒和印记效果总降 20%。':'诅咒与印记均持续 '+duration+' 秒。')+'</p>'+ 
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">'+cards+'</div>'+ 
    '</details>';
}
