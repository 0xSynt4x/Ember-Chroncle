import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,getStats} from '../src/core/engine.mjs';
import {stageStatusDock,syncStageStatus} from '../src/ui/stage-status.mjs';

const icon=name=>`<svg data-icon="${name}"></svg>`;
const dock=(s,stats=getStats(s))=>stageStatusDock(s,stats,{icon});

test('悬浮状态组：四按钮齐全，地图词缀与实战减免悬浮显示',()=>{
  const s=createGame('ranger',11);
  s.activeMap={item:{name:'试炼地图',tier:3,layout:0,mods:[{id:'deadliness',value:1.8}]},kills:0,portals:6};
  s.lastHit={raw:100,mitigated:60,amount:60};
  const html=dock(s);
  for(const label of ['地图词缀','角色状态','实战减免','挂机预测'])
    assert.ok(html.includes(`aria-label="${label}"`),`缺按钮 ${label}`);
  assert.match(html,/致命/);
  assert.match(html,/怪物暴击几率提高 180%/);
  assert.match(html,/敌暴击/);
  assert.match(html,/最近直击/);
  assert.match(html,/data-action="toggle-forecast"/);
  assert.match(html,/0\/4 · 点击展开/);
});

test('角色状态：常驻与异常分组，异常带层数与剩余时间',()=>{
  const s=createGame('ranger',12);
  s.fortifyStacks=5;s.fortifyTimer=3.2;
  s.charges.enabled=true;s.charges.stacks.power=[8,8,8];
  s.playerAilments.ignite=2.4;s.playerAilments.rate=10;
  s.playerAilments.bleeds=[{rate:5,remaining:4.1},{rate:3,remaining:2}];
  const stats=getStats(s);
  stats.persistentSkillStatus={x:{id:'pob-haste',active:true,level:20,pool:'mana',reservation:{cost:120}}};
  const html=dock(s,stats);
  assert.match(html,/常驻/);
  assert.match(html,/迅捷 · Lv\.20/);
  assert.match(html,/保留 120 魔力/);
  assert.match(html,/暴击球 ×3/);
  assert.match(html,/护体 ×5/);
  assert.match(html,/异常/);
  assert.match(html,/点燃/);
  assert.match(html,/流血 ×2/);
  assert.match(html,/流血 ×2<\/strong><small>5 秒/,'流血剩余取最长并向上取整');
  assert.match(html,/stage-dock-btn alert/,'有异常时状态按钮告警');
  assert.match(html,/stage-dock-badge alert">2</,'异常徽标计数');
});

test('无地图无状态时显示空态，动画页整合且旧散乱面板移除',async t=>{
  const s=createGame('ranger',13);
  const html=dock(s);
  assert.match(html,/无词缀/);
  assert.match(html,/常驻<\/div>\s*<p class="stage-pop-empty">无</);
  assert.match(html,/无异常/);

  globalThis.window={matchMedia:()=>({matches:true})};
  t.after(()=>{delete globalThis.window;});
  const {field}=await import('../src/game/field.mjs');
  const page=field(s,{icon,esc:String,hint:()=>'',landscape:()=>'',recentLoot:()=>'',logLines:()=>'',
    stageStatus:()=>dock(s)});
  const card=page.indexOf('id="battle-field"'),dockAt=page.indexOf('id="stage-dock"'),desk=page.indexOf('combat-desk');
  assert.ok(card<dockAt&&dockAt<desk,'悬浮组在动画卡内、控制栏之前');

  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(app,/combat-risk-readout/,'旧地图风险面板已移除');
  assert.doesNotMatch(app,/id="fight-reductions"/,'旧实战减免面板已移除');
  assert.match(app,/id="forecast-dock" hidden/,'挂机预测默认收起在动画页');
  assert.match(app,/case 'toggle-forecast'/,'挂机预测展开动作已接');
});

test('战斗同步原地更新悬浮组：不替换节点，悬停不闪、不钉住',t=>{
  const s=createGame('ranger',14);
  s.fortifyStacks=3;s.fortifyTimer=9;
  const stats=getStats(s);
  // 最小 DOM 替身：只验证同步保留原节点、只换内部内容。
  const makeItem=()=>{const btn={className:'stage-dock-btn',innerHTML:'旧图标',attrs:{'aria-expanded':'true'}};
    const pop={className:'stage-pop',innerHTML:'旧内容'};
    return {btn,pop,querySelector:sel=>sel.includes('btn')?btn:pop};};
  const items=[makeItem(),makeItem(),makeItem(),makeItem()];
  const dockEl={dataset:{},querySelectorAll:()=>items,replaceWith(){throw Error('不应整组替换');}};
  const freshItems=[makeItem(),makeItem(),makeItem(),makeItem()];
  freshItems.forEach((item,i)=>{item.pop.innerHTML=`新内容${i}`;item.btn.innerHTML=`新图标${i}`;});
  const holder={};
  Object.defineProperty(holder,'innerHTML',{set(){this.firstElementChild={dataset:{},querySelectorAll:()=>freshItems};}});
  globalThis.document={getElementById:()=>dockEl,createElement:()=>holder};
  t.after(()=>{delete globalThis.document;});
  syncStageStatus(s,stats,{icon});
  assert.equal(items[1].pop.innerHTML,'新内容1','悬浮框内容原地更新');
  assert.equal(items[3].btn.attrs['aria-expanded'],'true','展开状态不被同步覆盖');
  const signature=dockEl.dataset.signature;
  assert.ok(signature,'签名已记录');
  items[0].pop.innerHTML='哨兵';
  syncStageStatus(s,stats,{icon});
  assert.equal(items[0].pop.innerHTML,'哨兵','签名未变不重复更新');

  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.stage-dock-item:hover \.stage-pop[^{]*\{opacity:1/,'悬停显示');
  assert.doesNotMatch(css,/\.stage-pop\{[^}]*pointer-events:auto/,'悬浮框不接收鼠标不钉住');
  assert.doesNotMatch(css,/focus-within \.stage-pop/,'点击焦点不钉住悬浮框');
});

test('部署物：陷阱自动投掷在角色状态里可见并聚合计数',()=>{
  const s=createGame('shadow',14);
  s.gemInstances={g1:{id:'g1',definitionId:'pob-fire-trap'}};
  s.deployments={targetAt:0,instances:[
    {id:'d1',kind:'trap',sourceId:'g1',count:3,status:'active'},
    {id:'d2',kind:'trap',sourceId:'g1',count:2,status:'active'},
    {id:'d3',kind:'mine',sourceId:'g1',count:1,status:'expired'},
  ]};
  const html=dock(s);
  assert.match(html,/部署物/);
  assert.match(html,/火焰陷阱 ×5/);
  assert.match(html,/火焰陷阱 ×5/);
  assert.doesNotMatch(html,/地雷 · 自动投掷/);
});
