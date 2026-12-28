import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {wardrobe} from '../src/items/wardrobe.mjs';

const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');

test('装备行囊页：左列纸娃娃+药剂+行囊，仓库在右侧列',()=>{
  const s=createGame('ranger',11);
  const html=wardrobe(s,{rarity:'all',slot:'all',query:'',stashPage:1},[],{
    esc:String,icon:()=>'',slotIcon:()=>'',salvageControl:()=>'',
    flaskRow:'<section class="flask-panel">FLASK-ROW</section>',flasks:[],flaskCell:()=>'<span></span>',
  });
  const left=html.indexOf('poe-left-column'),doll=html.indexOf('paper-doll'),
    row=html.indexOf('FLASK-ROW'),bag=html.indexOf('poe-bag'),stash=html.indexOf('poe-stash');
  assert.ok(left>=0&&doll>left&&row>doll&&bag>row,'行囊应在纸娃娃药剂下面、同一左列');
  assert.ok(stash>bag,'仓库应在左列之后（右侧列）');
  assert.doesNotMatch(html,/poe-top|poe-doll-column/);
  // 顶部对齐：无「仓库 N 件」标题行，件数在页签徽章（0 也显示）。
  assert.doesNotMatch(html,/<strong>仓库/);
  assert.match(html,/bag-bar-compact stash-bar/);
  assert.match(html,/aria-label="仓库页，共 0 件"/);
  assert.match(html,/data-action="stash-page" data-id="1"[^>]*>1<b data-page-count="1">0<\/b>/);
});

test('布局样式：cell封顶48px整页居中、同一cell、纸娃娃12×6展开、窄屏单列',()=>{
  // cell 由整页宽反推但封顶 48px，宽屏整页按内容宽居中不填满；
  // 纸娃娃/药剂/行囊/仓库共用，仓库格与行囊同尺寸。
  assert.match(css,/\.poe-inventory\{display:grid;grid-template-columns:auto auto;justify-content:center;gap:14px;align-items:start;width:100%\}/);
  assert.match(css,/\.poe-left-column,\.poe-stash\{--cell:min\(48px,calc\(\(100cqw - 70px\)\/24\)\);min-width:0\}/);
  assert.match(css,/\.paper-doll\{display:grid;grid-template-columns:repeat\(12,var\(--cell\)\);grid-template-rows:repeat\(6,var\(--cell\)\)/);
  assert.doesNotMatch(css,/\.paper-doll\{[^}]*width:fit-content/);
  // 原版部位占格：武器/副手 2×4 两侧，头盔 2×2、项链 1×1、胸甲 2×3 居中，
  // 手套/鞋 2×2 下角，戒指 1×1 夹腰带 2×1。
  for(const [slot,col,row] of [['weapon','1/3','1/5'],['offhand','11/13','1/5'],['helmet','6/8','1/3'],
    ['amulet','8/9','1/2'],['body','6/8','3/6'],['gloves','1/3','5/7'],['boots','11/13','5/7'],
    ['ring1','5/6','6/7'],['belt','6/8','6/7'],['ring2','8/9','6/7']])
    assert.match(css,new RegExp(`\\.slot-${slot}\\{grid-column:${col.replace('/','\\/')};grid-row:${row.replace('/','\\/')}\\}`),slot);
  // 药剂 5 格每格 1×2 cell 居中；行囊 12×8、仓库 12×20 同 cell。
  assert.match(css,/\.poe-left-column \.flask-slots\{justify-content:center;gap:2px\}/);
  assert.match(css,/\.poe-left-column \.flask-slot\{flex:0 0 var\(--cell\);max-width:var\(--cell\);height:calc\(2\*var\(--cell\) \+ 2px\)/);
  assert.match(css,/\.poe-grid\{[^}]*grid-template-columns:repeat\(12,var\(--cell\)\)/);
  assert.match(css,/\.bag-grid\{grid-template-rows:repeat\(8,var\(--cell\)\)\}/);
  assert.match(css,/\.stash-grid\{grid-template-rows:repeat\(20,var\(--cell\)\)\}/);
  assert.match(css,/@media\(max-width:1100px\)\{\.poe-inventory\{grid-template-columns:auto\}\.poe-left-column,\.poe-stash\{--cell:min\(48px,calc\(\(100cqw - 28px\)\/12\)\)\}/);
  // 触屏可点：页签/锁定钮放大、锁定钮常显。
  assert.match(css,/@media\(pointer:coarse\)\{\.page-tab\{min-height:44px/);
  assert.match(css,/\.item-lock\{width:24px;height:24px;opacity:\.85\}/);
  // 页签行同高：行囊/仓库共用 bag-bar-compact 32px+8px，页签定高 32px；
  // 左列下移 40px 使纸娃娃顶与仓库网格顶对齐，窄屏单列取消，触屏 44+8。
  assert.match(css,/\.bag-bar-compact\{display:flex;align-items:flex-end;justify-content:space-between;gap:8px;min-height:32px;margin-bottom:8px\}/);
  assert.match(css,/\.page-tab\{position:relative;min-width:44px;height:32px/);
  assert.match(css,/\.poe-inventory:has\(>\.poe-stash\) \.poe-left-column\{padding-top:40px\}/);
  assert.match(css,/\.poe-stash\{margin-top:8px\}\.poe-inventory:has\(>\.poe-stash\) \.poe-left-column\{padding-top:0\}/);
  assert.match(css,/@media\(min-width:1101px\) and \(pointer:coarse\)\{\.poe-inventory:has\(>\.poe-stash\) \.poe-left-column\{padding-top:52px\}\}/);
  assert.doesNotMatch(css,/\.bag-bar\{/);
});

test('触屏点按查看：第一次点按看卡、第二次点同一件才拿起',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  const hover=readFileSync(new URL('../src/ui/equipment-hover.mjs',import.meta.url),'utf8');
  assert.match(hover,/function showFor\(trigger\)/);
  assert.match(app,/e\.pointerType==='touch'&&d\.el\.matches\('\[data-hover-item\],\[data-flask-tip\]'\)&&equipmentHints\.current\(\)!==d\.el/);
});

test('锻造页布局：左列同宽显式定值、右列占剩余、窄屏单列铸造在上',()=>{
  assert.match(css,/\.craft-layout\{--cell:48px;display:grid;grid-template-columns:minmax\(0,602px\) minmax\(0,1fr\)/);
  assert.doesNotMatch(css,/\.craft-layout\{[^}]*grid-template-columns:auto/);
  assert.match(css,/\.craft-left\{min-width:0\}/);
  assert.match(css,/\.craft-left \.poe-inventory\{grid-template-columns:auto\}/);
  assert.match(css,/\.craft-left \.poe-left-column\{--cell:min\(48px,calc\(\(100cqw - 28px\)\/12\)\)\}/);
  assert.match(css,/@media\(max-width:1100px\)\{\.craft-layout\{grid-template-columns:minmax\(0,1fr\)\}\.craft-right\{order:-1\}\}/);
});
