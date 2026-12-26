import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {ITEM_BASES_ALL,UNIQUE_BASES,applyBase} from '../src/items/item-bases.mjs';
import {gridCell} from '../src/items/wardrobe.mjs';
import {SIZE_BY_TYPE,itemSize} from '../src/items/grid-layout.mjs';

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

test('格子 CSS 约束图标不撑高：宽>高物品（腰带）不溢出成 2x2',()=>{
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  // 正方形 SVG 若无 min-height:0 会按宽高比把按钮撑到与宽度等高。
  assert.match(css,/\.grid-cell-wrap\{[^}]*grid-template-rows:minmax\(0,1fr\)[^}]*overflow:hidden/);
  assert.match(css,/\.grid-item\{[^}]*grid-template-rows:minmax\(0,1fr\)[^}]*min-height:0[^}]*overflow:hidden/);
  assert.match(css,/\.doll-item svg,\.grid-item svg\{[^}]*min-height:0/);
  assert.match(css,/\.doll-item,\.doll-empty\{[^}]*min-height:0[^}]*overflow:hidden/);
});
