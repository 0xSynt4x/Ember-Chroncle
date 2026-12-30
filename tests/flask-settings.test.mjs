import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,perform,advanceGame,getStats} from '../src/core/engine.mjs';
import {flaskShouldDrink, defaultFlaskConfig} from '../src/items/flasks.mjs';
import {wardrobe,bagSettingsPanel} from '../src/items/wardrobe.mjs';

const flask=(id,baseId)=>({id,baseId,name:baseId,level:1,rarity:'normal',quality:0,affixes:[]});
const slot=(baseId,mode,threshold=40,charges=30)=>({flask:flask('f',baseId),charges,activeUntil:0,mode,threshold});

test('喝药逻辑判定：生命/魔力阈值、充能满、效果结束、关闭',()=>{
  assert.equal(flaskShouldDrink(slot('life-small','life',50),{hpPct:.49,manaPct:1,active:false}),true);
  assert.equal(flaskShouldDrink(slot('life-small','life',50),{hpPct:.5,manaPct:1,active:false}),false);
  assert.equal(flaskShouldDrink(slot('mana-small','mana',30),{hpPct:1,manaPct:.2,active:false}),true);
  assert.equal(flaskShouldDrink(slot('granite','full',40,59),{hpPct:1,manaPct:1,active:false}),false);
  assert.equal(flaskShouldDrink(slot('granite','full',40,60),{hpPct:1,manaPct:1,active:false}),true);
  assert.equal(flaskShouldDrink(slot('granite','end',40,30),{hpPct:1,manaPct:1,active:false}),true);
  assert.equal(flaskShouldDrink(slot('granite','end',40,30),{hpPct:1,manaPct:1,active:true}),false);
  assert.equal(flaskShouldDrink(slot('life-small','off',95),{hpPct:.01,manaPct:0,active:false}),false);
  assert.equal(flaskShouldDrink(slot('life-small','life',95,5),{hpPct:.01,manaPct:1,active:false}),false,'充能不够不喝');
});

test('装配按种类给默认逻辑，flask-config 每瓶独立改模式与阈值',()=>{
  const s=createGame('ranger',21);
  assert.equal(s.flasks[0].mode,'life');assert.equal(s.flasks[1].mode,'mana');
  s.level=27; // 花岗岩药剂需求 27 级（原版）
  s.flasks.forEach(x=>{x.flask=null;});
  s.flaskBag=[flask('g','granite'),flask('l','life-small')];
  perform(s,'flask-equip',{id:'g',slot:0});perform(s,'flask-equip',{id:'l',slot:1});
  assert.equal(s.flasks[0].mode,'full');assert.equal(s.flasks[1].mode,'life');
  assert.equal(perform(s,'flask-config',{slot:1,mode:'mana',threshold:65}).ok,true);
  assert.equal(s.flasks[1].mode,'mana');assert.equal(s.flasks[1].threshold,65);
  assert.equal(s.flasks[0].mode,'full','另一瓶不受影响');
  perform(s,'flask-config',{slot:1,threshold:200});
  assert.equal(s.flasks[1].threshold,95,'阈值钳制');
  assert.equal(perform(s,'flask-config',{slot:1,mode:'bogus'}).ok,false);
  assert.deepEqual(defaultFlaskConfig(flask('h','hybrid-small')),{mode:'life',threshold:40});
});

test('实战：生命瓶按阈值喝并回血，魔力瓶按阈值喝并回蓝，关闭不喝',()=>{
  const s=createGame('ranger',22);
  s.running=true;
  const stats=getStats(s);
  s.playerHp=stats.maxHp*.3;s.mana=0;
  const lifeBefore=s.flasks[0].charges,manaBefore=s.flasks[1].charges;
  advanceGame(s,2);
  assert.ok(s.flasks[0].charges<lifeBefore,'生命瓶应被喝掉充能');
  assert.ok(s.flasks[1].charges<manaBefore,'魔力瓶应被喝掉充能');
  assert.ok(s.playerHp>stats.maxHp*.3,'生命应回复');
  assert.ok(s.mana>0,'魔力应回复');

  const s2=createGame('ranger',23);
  s2.running=true;
  perform(s2,'flask-config',{slot:0,mode:'off'});
  perform(s2,'flask-config',{slot:1,mode:'off'});
  s2.autoFlask=false;
  s2.playerHp=getStats(s2).maxHp*.1;s2.mana=0;
  const c0=s2.flasks[0].charges,c1=s2.flasks[1].charges;
  advanceGame(s2,1);
  assert.equal(s2.flasks[0].charges,c0);assert.equal(s2.flasks[1].charges,c1);
});

test('行囊本体只留页签+设置按钮，筛选等全进设置弹窗面板',()=>{
  const s=createGame('ranger',24);
  const f={rarity:'magic',slot:'all',query:'x',stashPage:1};
  const html=wardrobe(s,f,[],{esc:String,icon:()=>'',slotIcon:()=>'',flaskRow:'',flaskCells:'',flaskCount:0});
  assert.match(html,/data-action="bag-settings"/);
  assert.match(html,/bag-settings-btn filtered/,'筛选生效时设置按钮亮点');
  for(const gone of ['bag-head','id="bag-search"','data-action="bag-organize"','data-action="salvage-bulk"','id="inventory-salvage"'])
    assert.ok(!html.includes(gone),`行囊本体不应再有 ${gone}`);
  const panel=bagSettingsPanel(s,f,[],{esc:String,icon:()=>'',lootControl:()=>'<button data-action="loot-filter-open">过滤器</button>',flaskCount:0});
  for(const needle of ['bag-settings-panel','bag-capacity-bar','id="bag-count"','rarity-tab tab-unique','id="bag-search"',
    'data-action="bag-reset"','data-action="legends"','data-action="bag-organize"','data-action="salvage-bulk"',
    'id="bag-results"','data-action="loot-filter-open"'])
    assert.ok(panel.includes(needle),`设置弹窗缺 ${needle}`);
  assert.match(panel,/rarity-tab tab-all[^>]*><i><\/i>全部<b>\d+<\/b>/);
});
