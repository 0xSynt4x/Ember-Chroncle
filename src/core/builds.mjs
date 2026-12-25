import {createGame,deserializeGame,getStats,serializeGame} from './engine.mjs';
import {CLASSES} from './data.mjs';
import {makeSandbox} from './sandbox.mjs';
import {newGemRuntimeEntry} from '../skills/gem-runtime.mjs';
const fields='classId level ascendancy equipment gemInstances gemRuntime stance allocated counter mark stacking autoFlask flaskQuality flaskThreshold flaskEffect'.split(' ');
const optional=['savedLink','jewels','jewelBag','clusterAlloc','historyJewel','masteries'];
const modes=['orbStrategy','warcry','warcryQuality','tincture','retaliation'];
const allowed=new Set([...fields,...optional,...modes]);
function buildGemRuntime(state){
  return Object.fromEntries(Object.entries(state.gemInstances).map(([instanceId,instance])=>[instanceId,{
    ...newGemRuntimeEntry(instance.definitionId,instance.level),
    reservationPool:state.gemRuntime?.[instanceId]?.reservationPool||'mana',
  }]));
}
export function exportBuild(s){
  const build=Object.fromEntries([...fields,...optional].map(k=>[k,k==='gemRuntime'?buildGemRuntime(s):s[k]]));
  Object.assign(build,{
    orbStrategy:s.charges.strategy,warcry:s.warcries.id,warcryQuality:s.warcries.quality,
    tincture:s.utility.tincture,retaliation:s.utility.retaliation,
  });
  const text=JSON.stringify({version:5,build});
  importBuild(text);
  return text;
}
export function importBuild(text){
  if(typeof text!=='string'||text.length>200000)throw Error('方案过大或格式错误。');
  let data;
  try{data=JSON.parse(text,(k,v)=>{
    if(['__proto__','prototype','constructor'].includes(k)||/[<>"'`]/.test(k)||typeof v==='string'&&/[<>"`]/.test(v))throw Error();
    return v;
  });}catch{throw Error('方案内容无效，请粘贴完整方案。');}
  const b=data?.build;
  if(data?.version!==5||!b||Object.keys(data).length!==2)throw Error('构筑方案版本无效，需要第 5 版。');
  if(Object.keys(b).some(k=>!allowed.has(k))||[...fields,...modes].some(k=>!Object.hasOwn(b,k))||!CLASSES.some(c=>c.id===b.classId)||!['clear','retain'].includes(b.orbStrategy))throw Error('构筑字段无效。');
  const s=createGame(b.classId,931);
  for(const k of [...fields,...optional])if(Object.hasOwn(b,k))s[k]=b[k];
  s.inventory=[];s.sequence=1e8;s.bosses.fill(1);s.highestZone=11;
  s.charges.strategy=b.orbStrategy;
  s.warcries.id=b.warcry;
  s.warcries.quality=b.warcryQuality;
  s.utility.tincture=b.tincture;
  s.utility.retaliation=b.retaliation;
  // 低级沙盒允许预选升华；不放宽正式角色的存档规则。
  const early=s.level<20&&s.ascendancy!==null;
  if(early){if(!CLASSES.find(c=>c.id===s.classId).ascendancies.some(a=>a.id===s.ascendancy))throw Error('升华无效。');s.ascendancy=null;}
  const box=makeSandbox(deserializeGame(serializeGame(s)));
  if(early)box.ascendancy=b.ascendancy;
  const stats=getStats(box);box.playerHp=stats.maxHp;box.mana=stats.manaCap;box.barrier=stats.barrierMax;
  return box;
}

const key='ember.builds.v5';
export function library(){
  const rows=JSON.parse(localStorage.getItem(key)||'[]');
  if(!Array.isArray(rows)||rows.length>12||rows.some(r=>typeof r?.name!=='string'||typeof r.text!=='string'))throw Error('方案库格式异常。');
  return rows;
}
export function changeLibrary(row,index){
  const rows=library();
  if(row){
    if(!row.name||rows.some(x=>x.name===row.name))throw Error('请输入不重复的方案名。');
    if(rows.length>=12)throw Error('已存满 12 套，请先移除旧方案。');
    rows.push(row);
  }else if(rows[index])rows.splice(index,1);
  localStorage.setItem(key,JSON.stringify(rows));
}
export function buildsView(esc){
  let options='';
  try{options=library().map((r,i)=>`<option value="${i}">${esc(r.name)}</option>`).join('');}catch{options='<option disabled>无法读取本地方案</option>';}
  return `<details class="panel bench-panel" id="builds"><summary>构筑研究 · 升级对比与方案库</summary>
    <div class="bench-actions"><button class="btn primary" data-action="build-review">分析装备与天赋</button></div><div id="upgrades" style="padding-inline:14px;overflow-wrap:anywhere"></div>
    <p>本地最多 12 套，所有角色共用。仅保留构筑，不带行囊、货币与战斗进度。载入会替换当前试配，正式角色不变。</p>
    <div class="bench-actions"><input class="select" id="build-name" aria-label="新方案名称" maxlength="24" placeholder="新方案名称" style="min-width:0;max-width:100%"><button class="btn" data-action="build-store">保存当前方案</button></div>
    <div class="bench-actions"><select class="select" aria-label="本地方案" style="min-width:0;max-width:100%" id="build-list">${options||'<option disabled>尚无方案</option>'}</select>${options?'<button class="btn" data-action="build-load">载入沙盒</button><button class="btn" data-action="build-delete">移除</button>':''}</div>
    <p>导出后复制下方文字分享。收到方案后粘贴到这里，再导入沙盒。</p>
    <textarea class="select" id="build-text" aria-label="构筑分享内容" maxlength="200000" style="width:100%;height:70px;white-space:pre-wrap;overflow-wrap:anywhere"></textarea>
    <div class="bench-actions"><button class="btn" data-action="build-export">导出当前方案</button><button class="btn" data-action="build-import">导入沙盒</button></div></details>`;
}
