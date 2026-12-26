import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {bagItems,organizeBag,wardrobe} from '../src/items/wardrobe.mjs';

const filters={rarity:'all',slot:'all',query:''};
const flask=(id,baseId,rarity,level)=>({id,baseId,name:baseId,level,rarity,quality:0,affixes:[]});

test('行囊不自动整理：按入袋顺序显示，筛选不重排也不改原顺序',()=>{
  const s=createGame('ranger',7);
  const belt=generateItem(s,30,'rare','belt');
  const helm=generateItem(s,10,'magic','helmet');
  const ring=generateItem(s,50,'rare','ring1');
  s.inventory.push(belt,helm,ring);
  assert.deepEqual(bagItems(s,filters).map(i=>i.id),[belt.id,helm.id,ring.id]);
  assert.deepEqual(bagItems(s,{...filters,sort:'level'}).map(i=>i.id),[belt.id,helm.id,ring.id]);
  assert.deepEqual(s.inventory.map(i=>i.id),[belt.id,helm.id,ring.id]);
});

test('自动整理按钮才整理：装备按部位/稀有度/物等，药剂按种类分组',()=>{
  const s=createGame('ranger',8);
  const belt=generateItem(s,30,'rare','belt');
  const helmLow=generateItem(s,10,'magic','helmet');
  const helmHigh=generateItem(s,50,'rare','helmet');
  s.inventory.push(belt,helmLow,helmHigh);
  s.flaskBag=[flask('f2','mana','normal',20),flask('f1','life','magic',5),flask('f3','mana','magic',30)];
  organizeBag(s);
  assert.deepEqual(s.inventory.map(i=>i.id),[helmHigh.id,helmLow.id,belt.id]);
  assert.deepEqual(s.flaskBag.map(f=>f.id),['f1','f3','f2']);
  // 整理后显示顺序就是整理后的顺序，不再二次自动排
  assert.deepEqual(bagItems(s,filters).map(i=>i.id),[helmHigh.id,helmLow.id,belt.id]);
});

test('未装备药剂在行囊格子里，装备药剂行在纸娃娃下面，有自动整理按钮无排序下拉',()=>{
  const s=createGame('ranger',9);
  const item=generateItem(s,10,'rare','belt');s.inventory.push(item);
  const html=wardrobe(s,{...filters,stashPage:1},[item],{
    esc:String,icon:()=>'',slotIcon:()=>'',salvageControl:()=>'',
    flaskRow:'<section class="flask-panel">FLASK-ROW</section>',
    flaskCells:'<button class="grid-item flask-cell" data-action="flask-inspect">FLASK-CELL</button>',
    flaskCount:1,
  });
  const doll=html.indexOf('paper-doll'),row=html.indexOf('FLASK-ROW'),bag=html.indexOf('poe-bag');
  assert.ok(doll>=0&&row>doll&&bag>row,'药剂行应在纸娃娃之后、行囊之前');
  const grid=html.slice(html.indexOf('bag-grid'));
  assert.ok(grid.includes('FLASK-CELL'),'未装备药剂应在行囊格子里');
  assert.match(html,/data-action="bag-organize"[^>]*>.*自动整理/);
  assert.doesNotMatch(html,/bag-sort|行囊排序/);
  assert.match(html,/id="bag-results"[^>]*>2 件</);
});

test('药剂装配/卸下仍走行囊：装上后离开行囊，卸下回到行囊',()=>{
  const s=createGame('ranger',10);
  s.flasks.forEach(slot=>{slot.flask=null;});
  s.flaskBag=[flask('f1','life','normal',1)];
  assert.equal(perform(s,'flask-equip',{id:'f1',slot:2}).ok,true);
  assert.equal(s.flaskBag.length,0);
  assert.equal(s.flasks[2].flask.id,'f1');
  assert.equal(perform(s,'flask-unequip',{slot:2}).ok,true);
  assert.deepEqual(s.flaskBag.map(f=>f.id),['f1']);
  assert.equal(s.flasks[2].flask,null);
});
