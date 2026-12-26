import {impaleStats} from '../skills/marks.mjs';
const seconds=time=>(Math.ceil(time*10)/10).toFixed(1);
const percent=value=>+(value*100).toFixed(2)+'%';
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function impaleLayersText(enemy){
  const groups=new Map();
  for(const layer of enemy.impales??[]){
    const remaining=layer.hits+' 次 · '+seconds(layer.remaining)+' 秒';
    groups.set(remaining,(groups.get(remaining)??0)+1);
  }
  const details=[...groups].map(([remaining,count])=>count+' 层剩余 '+remaining);
  if(enemy.impaleLock>0)details.push(seconds(enemy.impaleLock)+' 秒后可再次穿刺');
  return details.length?'穿刺 · '+details.join('，'):'';
}
export function impaleText(s,stats={}){
  const layers=s.enemy?impaleLayersText(s.enemy):'';
  if(layers)return layers;
  const chance=impaleStats(s,stats).chance;
  return chance>0?'穿刺几率 '+percent(chance)+' · 当前目标未被穿刺':'当前没有穿刺几率来源';
}
export function impaleView(s,stats={}){
  const impale=impaleStats(s,stats);
  return '<details class="guide" id="impale-panel">'+
    '<summary style="cursor:pointer;color:var(--gold)">穿刺 · 几率 '+percent(impale.chance)+'</summary>'+
    '<p id="impale-status" style="white-space:pre-line">'+esc(impaleText(s,stats))+'</p>'+
    '<p>物理命中按穿刺几率在敌人身上储存一层穿刺：每层记录该次物理伤害的 '+percent(impale.strength)+'，在 '+impale.duration+' 秒内的后续 '+impale.hits+' 次物理命中中逐次附加。'+(stats.theImpaler?'穿刺者每次施加 '+impale.layers+' 层，5 秒后可再次穿刺。':'')+'</p>'+
    '</details>';
}
