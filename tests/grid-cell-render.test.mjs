import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {ITEM_BASES_ALL,UNIQUE_BASES,applyBase} from '../src/items/item-bases.mjs';
import {gridCell} from '../src/items/wardrobe.mjs';
import {SIZE_BY_TYPE,itemSize} from '../src/items/grid-layout.mjs';
import {gearArt} from '../src/ui/gear-art.mjs';

test('全部基底渲染 span 与尺寸表一致，腰带 2x1',()=>{
  const s=createGame('ranger',21);
  for(const def of [...ITEM_BASES_ALL,...UNIQUE_BASES]){
    const slot=def.slot==='ring'?'ring1':def.slot;
    const item=generateItem(s,80,'rare',slot,def.weaponType);
    applyBase(item,def,()=>.5);
    const {w,h}=itemSize(item);
    const html=gridCell(s,item,String,undefined,{page:0,x:0,y:0});
    assert.match(html,new RegExp(`grid-column:1/span ${w};grid-row:1/span ${h}`),
      `${def.english} (${def.type}) 应渲染 ${w}x${h}`);
  }
  const beltDef=ITEM_BASES_ALL.find(b=>b.english==='Chain Belt');
  assert.deepEqual(SIZE_BY_TYPE[beltDef.type],[2,1]);
});

test('腰带图标本身是 2:1 宽幅，不靠 CSS 高度约束压正方形图标',()=>{
  assert.match(gearArt({slot:'belt'}),/viewBox="0 0 128 64"/);
  for(const slot of ['helmet','body','gloves','boots','amulet','offhand'])
    assert.match(gearArt({slot}),/viewBox="0 0 64 64"/,`${slot} 应保持正方形图标`);
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  // a4cdf48 的高度约束已回退：格子规则恢复原样。
  assert.doesNotMatch(css,/\.grid-cell-wrap\{[^}]*grid-template-rows:minmax\(0,1fr\)/);
  assert.doesNotMatch(css,/\.grid-item\{[^}]*grid-template-rows:minmax\(0,1fr\)/);
  assert.doesNotMatch(css,/\.doll-item svg,\.grid-item svg\{[^}]*min-height:0/);
});
