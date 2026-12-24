import {MARKS,impaleStats} from '../skills/marks.mjs';
import {SUPPORTS} from '../skills/skill-data.mjs';
const sourceGem=id=>SUPPORTS.find(g=>g.mechanic?.type==='mark'&&g.mechanic.id===id);
const seconds=time=>(Math.ceil(time*10)/10).toFixed(1);
const percent=value=>+(value*100).toFixed(2)+'%';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function impaleText(enemy){
  const groups=new Map();
  for(const layer of enemy.impales??[]){
    const remaining=layer.hits+' 次 · '+seconds(layer.remaining)+' 秒';
    groups.set(remaining,(groups.get(remaining)??0)+1);
  }
  const details=[...groups].map(([remaining,count])=>count+' 层剩余 '+remaining);
  if(enemy.impaleLock>0)details.push(seconds(enemy.impaleLock)+' 秒后可再次穿刺');
  return details.length?'穿刺 · '+details.join('，'):'';
}
export function markText(s,access={},stats={}){
  const puncture=s.mark==='puncture';
  const active=markSources(access,stats);
  const automatic=(s.enemy?.marks??[]).filter(mark=>mark.stacks>0&&mark.remaining>0);
  const markLine=automatic.map(effect=>{
    const name=MARKS.find(mark=>mark.id===effect.kind)?.name??effect.kind;
    return name+' · '+effect.stacks+' 层 · 剩余 '+seconds(effect.remaining)+' 秒';
  });
  const impales=s.enemy?impaleText(s.enemy):'';
  if(!s.enemy&&!puncture&&!markLine.length)return active.length?active.length+' 种异常刻印来源自动运行 · 等待目标':'当前没有异常刻印来源';
  if(!s.enemy)return (active.length?active.length+' 种来源自动运行 · ':'')+(puncture?'穿刺已选用 · ':'')+'等待目标';
  if(puncture)markLine.unshift(impales||'穿刺已选用 · 当前目标未被穿刺');
  else if(impales)markLine.push(impales);
  if(!markLine.length)return active.length?'来源自动运行 · 当前目标等待命中施加刻印':'当前目标未中刻印';
  return markLine.join('　');
}
function markSources(access,stats){
  const mechanics=stats?.mechanicAccess;
  const active=mechanics?.markOrder??MARKS.filter(mark=>mark.id!=='puncture'&&access?.[mark.id]).map(mark=>mark.id);
  return active;
}
export function markView(s,access={},stats={}){
  const selected=s.mark==='puncture';
  const active=markSources(access,stats);
  const impale=impaleStats(s,stats);
  const cards=MARKS.map(({id,name,desc,chance,duration,maxStacks,bossStacks})=>{
    const isPuncture=id==='puncture',order=active.indexOf(id),automatic=order>=0;
    const source=sourceGem(id);
    const targetEffect=s.enemy?.marks?.find(mark=>mark.kind===id&&mark.stacks>0&&mark.remaining>0);
    const details=isPuncture
      ?'印记提供 +'+percent(chance)+' 穿刺几率，当前合计 '+percent(impale.chance)+'<br>每层记录 '+percent(impale.strength)+' 物理伤害 · '+impale.duration+' 秒内触发 '+impale.hits+' 次'+(stats.theImpaler?'<br>穿刺者每次施加 '+impale.layers+' 层，5 秒后可再次穿刺。':'')
      :'命中后 '+percent(chance)+' 触发 · 持续 '+duration+' 秒<br>普通敌人最多 '+maxStacks+' 层 · 首领最多 '+bossStacks+' 层';
    const sourceStatus=isPuncture
      ?access.puncture?'可选配置 · '+(selected?'已选用':'未选用')+' · 来源：'+(source?.name??'穿刺印记辅助'):'需连接'+(source?.name??'穿刺印记辅助')
      :automatic?(order+1)+' · 来源：'+(source?.name??'对应印记辅助')+' · 命中时自动施加':'需连接'+(source?.name??'对应印记辅助');
    const punctureControl=isPuncture&&access.puncture
      ?'<button type="button" class="btn small '+(selected?'primary':'')+'" data-action="mark" data-id="puncture" aria-label="'+(selected?'取消选择':'选择')+'穿刺印记" aria-pressed="'+selected+'">'+(selected?'已选择':'选择')+'</button>'
      :'';
    return '<article style="display:flex;flex-direction:column;gap:6px;padding:12px;border:1px solid '+((isPuncture?selected:automatic)?'#96784c':'#423929')+';background:#14171c;line-height:1.6;font-size:12px">'+
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><strong style="font-size:15px;color:var(--gold)">'+(automatic?(order+1)+'. ':'')+esc(name)+'</strong>'+punctureControl+'</div>'+ 
      '<div>'+esc(desc)+'</div>'+ 
      '<div class="muted">'+esc(sourceStatus)+(targetEffect?' · 当前目标 '+targetEffect.stacks+' 层':'')+'</div>'+ 
      '<div class="muted" style="margin-top:auto">'+details+'</div>'+ 
      '</article>';
  }).join('');
  const summary=active.map(id=>MARKS.find(mark=>mark.id===id)?.name).filter(Boolean).join('、');
  return '<details class="guide" id="mark-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">异常刻印 · '+active.length+' 种自动施加'+(summary?' · '+esc(summary):'')+(selected?' · 穿刺已选用':'')+'</summary>'+ 
    '<p id="mark-status" style="white-space:pre-line">'+esc(markText(s,access,stats))+'</p>'+ 
    '<p>破甲、灼烧、易碎、衰弱和枯萎由有效辅助在命中时自动尝试施加，不需要选择开关；不同种类可以并存。来源失效后停止新施加，目标现有层数按剩余时间结束。穿刺是独立的构筑选择：辅助来源只解锁选项，选用后提高物理命中的穿刺几率。</p>'+ 
    '<p>已施加刻印再次触发时刷新持续时间。击杀后可向同区下一个目标传播 1 层，最多持续 2 秒。</p>'+ 
    '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:10px">'+cards+'</div>'+ 
    '</details>';
}
