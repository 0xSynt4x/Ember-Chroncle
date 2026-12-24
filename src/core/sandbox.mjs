import {CLASSES} from './data.mjs';
import {getStats} from './engine.mjs';

export function makeSandbox(source,max=false){
  if(source.sandbox)throw Error('不能在沙盒内再次复制角色。');
  const s=structuredClone(source);
  s.sandbox=true;s.running=false;s.gold=1e9;
  for(const id of Object.keys(s.currency))s.currency[id]=9999;
  if(max){
    s.level=100;s.xp=0;s.highestZone=s.bosses.length-1;
    s.bosses=s.bosses.map(n=>Math.max(1,n));
    s.playerHp=getStats(s).maxHp;
  }
  return s;
}

export function sandboxEntry(){return `<details class="panel bench-panel" id="sandbox-entry"><summary>构筑沙盒 · 免费试配</summary>
  <p>复制角色并补足金币与通货。满级模式还会解锁全部区域首领珠宝。试配期间正式旅途暂停；退出或刷新即丢弃试配，不会写入正式存档。</p>
  <div class="bench-actions"><button class="btn" data-action="sand-copy">复制当前角色</button><button class="btn primary" data-action="sand-max">模拟 100 级</button></div></details>`;}

export function sandboxBanner(s,base){
  const stats=getStats(s),asc=CLASSES.find(c=>c.id===s.classId).ascendancies;
  return `<section class="panel bench-panel" id="sand-banner"><div class="bench-actions"><strong class="gold">构筑沙盒 · Lv.${s.level} · 不保存</strong><button class="btn small" data-action="sand-exit">退出并丢弃试配</button></div>
    <p>正式 → 试配　直击参考 DPS ${Math.round(base.dps)} → ${Math.round(stats.dps)}　生命 ${base.maxHp} → ${stats.maxHp}</p>
    <div class="bench-actions"><button class="btn small" data-view="tree">天赋与珠宝</button><button class="btn small" data-view="skills">技能与光环</button><button class="btn small" data-view="craft">试配装备</button></div>
    <p>试选升华 · 仅对副本生效</p><div class="bench-actions">${[...asc,{id:'',name:'不升华'}].map(a=>`<button class="btn small" data-action="sand-asc" data-id="${a.id}" ${a.id===(s.ascendancy||'')?'disabled':''}>${a.name}</button>`).join('')}</div></section>`;
}
