import {CLASSES} from './data.mjs';
import {getStats} from './engine.mjs';

export function makeSandbox(source,max=false){
  if(source.sandbox)throw Error('不能在沙盒内再次复制角色。');
  const s=structuredClone(source);
  s.sandbox=true;s.running=false;
  for(const id of Object.keys(s.currency))s.currency[id]=9999;
  if(max){
    s.level=100;s.xp=0;s.highestZone=s.bosses.length-1;
    s.bosses=s.bosses.map(n=>Math.max(1,n));
    s.playerHp=getStats(s).maxHp;
  }
  return s;
}

export function sandboxEntry(){return `<details class="panel bench-panel" id="sandbox-entry"><summary>构筑沙盒</summary>
  <p class="muted">复制角色 · 通货补足 · 不写存档</p>
  <div class="bench-actions"><button class="btn" data-action="sand-copy">复制角色</button><button class="btn primary" data-action="sand-max">模拟 100 级</button></div></details>`;}

export function sandboxBanner(s,base){
  const stats=getStats(s),asc=CLASSES.find(c=>c.id===s.classId).ascendancies;
  return `<section class="panel bench-panel" id="sand-banner"><div class="bench-actions"><strong class="gold">构筑沙盒 · Lv.${s.level} · 不保存</strong><button class="btn small" data-action="sand-exit">退出</button></div>
    <p>DPS ${Math.round(base.dps)} → ${Math.round(stats.dps)}　生命 ${base.maxHp} → ${stats.maxHp}</p>
    <div class="bench-actions"><button class="btn small" data-view="tree">天赋</button><button class="btn small" data-view="inventory" data-stash-tab="skills">技能</button><button class="btn small" data-view="craft">装备</button></div>
    <p class="muted">升华（仅副本）</p><div class="bench-actions">${[...asc,{id:'',name:'不升华'}].map(a=>`<button class="btn small" data-action="sand-asc" data-id="${a.id}" ${a.id===(s.ascendancy||'')?'disabled':''}>${a.name}</button>`).join('')}</div></section>`;
}
