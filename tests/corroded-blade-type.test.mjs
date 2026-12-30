import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {gridCell,itemDetail,baseTypeZh} from '../src/items/wardrobe.mjs';
import {itemSize} from '../src/items/grid-layout.mjs';
import {bagLayout} from '../src/ui/bag-grid.mjs';

function candidate(s,english,rarity='rare'){
  const base=ITEM_BASES.find(b=>b.english===english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(s,Math.max(5,base.requirements.level),rarity,slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  return item;
}

test('腐蚀之刃是双手剑：占格 2×4、弹窗写明类型、不能配盾',()=>{
  const s=createGame('ranger',7);s.level=100;
  const blade=candidate(s,'Corroded Blade');
  blade.name='暮光守望';
  assert.deepEqual(itemSize(blade),{w:2,h:4});
  assert.equal(baseTypeZh(blade),'双手剑');
  assert.match(gridCell(s,blade,String,undefined,{page:0,x:0,y:0}),
    /grid-column:1\/span 2;grid-row:1\/span 4/);
  const html=itemDetail(s,blade,null,String).html;
  assert.match(html,/plate-base">腐蚀之刃<\/div><div class="plate-type">双手剑<\/div>/);
  // 装上双手剑后盾牌装备被拒，提示说清双手不能配盾。
  assert.equal(perform(s,'equip',{id:blade.id}).ok,true);
  const shield=candidate(s,'Plank Kite Shield');
  const denied=perform(s,'equip',{id:shield.id});
  assert.equal(denied.ok,false);
  assert.match(denied.message,/双手武器（腐蚀之刃），不能配盾牌/);
});

test('细剑与单手剑类型区分，全部基底类型行有中文',()=>{
  const s=createGame('ranger',8);s.level=100;
  assert.equal(baseTypeZh(candidate(s,'Rusted Spike')),'细剑');
  assert.equal(baseTypeZh(candidate(s,'Rusted Sword')),'单手剑');
  assert.equal(baseTypeZh(candidate(s,'Glass Shank')),'匕首');
  for(const base of ITEM_BASES){
    const item={baseId:base.id,slot:base.slot,weaponType:base.weaponType};
    assert.match(baseTypeZh(item),/^[一-鿿]+$/,`${base.english} 类型行应为中文`);
  }
});

test('显示布局守行界：越界双手剑不被裁成 2×3',()=>{
  const s=createGame('ranger',9);s.level=100;
  const blade=candidate(s,'Corroded Blade');
  blade.pos={page:0,x:0,y:5}; // 5+4>8 行，旧显示会裁掉一行
  const shown=bagLayout(s).get(blade.id);
  assert.ok(shown.y+4<=8,`显示坐标应在 8 行内，实际 y=${shown.y}`);
});
