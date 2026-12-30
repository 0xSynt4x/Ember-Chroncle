import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem,perform,bulkSalvagePlan,advanceGame,
  serializeGame,deserializeGame} from '../src/core/engine.mjs';

// 2026-12-30 用户拍板：批量出售按选中稀有度卖全部（如魔法），
// 锁定、镶宝石不卖，确认快照带稀有度复核。
test('bulk sell by selected rarity sells all magic except locked/socketed',()=>{
  const s=createGame('ranger',307);
  const magicA=generateItem(s,10,'magic','helmet');
  const magicCrafted=generateItem(s,10,'magic','boots');magicCrafted.drop=false;
  const magicLocked=generateItem(s,10,'magic','gloves');magicLocked.protected=true;
  const magicSocketed=generateItem(s,10,'magic','body');
  magicSocketed.sockets={...(magicSocketed.sockets||{}),
    gemIds:(magicSocketed.sockets?.gemIds?.length?magicSocketed.sockets.gemIds:[null])
      .map((_,i)=>i===0?'gem-test':null)};
  const rare=generateItem(s,10,'rare','belt');
  const unique=generateItem(s,10,'unique','ring1');
  s.inventory=[magicA,magicCrafted,magicLocked,magicSocketed,rare,unique];
  const plan=bulkSalvagePlan(s,{rarity:'magic'});
  assert.deepEqual(plan.ids,[magicA.id,magicCrafted.id]);
  assert.equal(plan.protected,1);
  assert.equal(plan.socketed,1);
  // 确认时稀有度不符（清单混入稀有）原子拒绝，不部分成交
  const before=structuredClone(s);
  const bad=perform(s,'salvage-bulk',{ids:[magicA.id,rare.id],rarity:'magic'});
  assert.equal(bad.ok,false);
  assert.deepEqual(s,before);
  const ok=perform(s,'salvage-bulk',{ids:plan.ids,rarity:'magic'});
  assert.ok(ok.ok,ok.message);
  assert.deepEqual(s.inventory.map(i=>i.id),
    [magicLocked.id,magicSocketed.id,rare.id,unique.id]);
  // 选中传奇可卖传奇
  const uniquePlan=bulkSalvagePlan(s,{rarity:'unique'});
  assert.deepEqual(uniquePlan.ids,[unique.id]);
});

// 2026-12-30 用户拍板：每次伤害独立冒数字，1.66s 上飘淡化；
// 设置可合并简化。事件逐条记录且合计等于聚合飘字。
test('damage float events are independent per hit and sum to aggregate',()=>{
  const s=createGame('shadow',7);
  s.running=true;
  let multiEventTicks=0,critEvents=0,dotEvents=0;
  for(let i=0;i<400;i++){
    const seqBefore=s.damageFloatSeq||0;
    advanceGame(s,.25);
    const events=(s.damageFloatEvents||[]).filter(e=>e.seq>seqBefore);
    const f=s.damageFloat;
    if(!events.length||!f||f.at!==s.elapsed)continue;
    const eventSum=events.reduce((a,e)=>a+e.amount,0);
    assert.ok(Math.abs(eventSum-(f.direct+f.dot+f.ally))<1e-6,
      `tick ${i} 事件合计 ${eventSum} 聚合 ${f.direct+f.dot+f.ally}`);
    assert.ok(events.every((e,j)=>j===0||e.seq>events[j-1].seq),'序号递增');
    if(events.length>1)multiEventTicks++;
    critEvents+=events.filter(e=>e.crit).length;
    dotEvents+=events.filter(e=>e.kind==='dot').length;
  }
  assert.ok(multiEventTicks>0,'存在同拍多条独立伤害事件');
  assert.ok(critEvents>0,'暴击标记到独立事件');
  assert.ok(dotEvents>0,'持续伤害独立事件');
  assert.ok((s.damageFloatEvents||[]).length<=160,'事件上限防堆积');
  // 瞬态事件不进存档
  const saved=serializeGame(s);
  assert.equal(saved.includes('damageFloatEvents'),false);
});

test('damage float mode three-way setting persists, default independent',()=>{
  const s=createGame('ranger',311);
  assert.equal(s.damageFloatMode,'independent');
  for(const mode of ['merged','hidden','independent']){
    assert.ok(perform(s,'damageFloatMode',{mode}).ok);
    assert.equal(s.damageFloatMode,mode);
    assert.equal(deserializeGame(serializeGame(s)).damageFloatMode,mode);
  }
  assert.equal(perform(s,'damageFloatMode',{mode:'bogus'}).ok,false);
  const raw=JSON.parse(serializeGame(s));
  delete raw.damageFloatMode;raw.damageFloatMerged=true;
  assert.equal(deserializeGame(JSON.stringify(raw)).damageFloatMode,'merged',
    '旧合并开关存档迁到合并档');
  delete raw.damageFloatMerged;
  assert.equal(deserializeGame(JSON.stringify(raw)).damageFloatMode,'independent',
    '无设置默认独立飘字');
});

test('stage spawns independent floats lasting 1.66s, settings exposes merge toggle',()=>{
  const stage=readFileSync(new URL('../src/game/stage.mjs',import.meta.url),'utf8');
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.match(stage,/DAMAGE_FLOAT_MS=1660/);
  assert.match(stage,/damage-float-layer/);
  assert.match(stage,/spawnDamageEvent/);
  assert.match(stage,/damageFloatMode==='merged'/);
  assert.match(stage,/damageFloatMode!=='hidden'/);
  assert.doesNotMatch(stage,/floating\(el\('\.damage-num'\)/,'不再单元素覆盖');
  assert.match(app,/伤害数字/);
  assert.match(app,/data-action="damage-float-mode" data-mode=/);
  assert.match(app,/\['independent','独立'\],\['merged','合并'\],\['hidden','不显示'\]/);
  assert.match(app,/inventoryFilter='all';render\(\);/,'批量出售成功切回全部');
  assert.match(css,/\.damage-float-layer\{/);
  assert.match(css,/\.float-num\.dot-chaos\{color:#c77dff\}/);
  assert.match(css,/\.float-num\.ally-damage-num\{color:#6db9ff\}/);
});
