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
});

test('布局样式：行囊仓库两列同宽封顶格子同尺寸、窄屏单列仓库在下',()=>{
  // 列宽必须显式定值，auto 列会按内容 max-content 定宽把另一列挤成窄条。
  // 两列同宽：同为 12 列，格子才一样大；右列占剩余宽度时宽屏仓库格子
  // 比行囊大、窄屏又比行囊小（缩放不一致）。
  assert.match(css,/\.poe-inventory\{[^}]*display:grid;grid-template-columns:repeat\(2,minmax\(0,602px\)\)/);
  assert.doesNotMatch(css,/\.poe-inventory\{[^}]*grid-template-columns:minmax\(0,602px\) minmax\(0,1fr\)/);
  assert.doesNotMatch(css,/\.poe-inventory\{[^}]*grid-template-columns:auto/);
  assert.match(css,/\.poe-left-column\{[^}]*width:100%;min-width:0/);
  // 纸娃娃/药剂与行囊同一 cell 基准：cell 由左列宽按行囊 12 列反推，
  // 纸娃娃 8×6 格居中不拉满（拉满时每格约行囊格 1.5 倍、比例失调）。
  assert.match(css,/\.poe-left-column\{[^}]*container-type:inline-size/);
  assert.match(css,/--cell:calc\(\(100cqw - 28px\)\/12\)/);
  assert.match(css,/\.paper-doll\{[^}]*grid-template-columns:repeat\(8,var\(--cell\)\);grid-template-rows:repeat\(6,var\(--cell\)\);gap:2px;width:fit-content;margin-inline:auto/);
  assert.doesNotMatch(css,/\.poe-left-column \.paper-doll\{width:100%/);
  // 原版部位占格：武器/副手 2×4、头盔/手套/鞋 2×2、胸甲 2×3、腰带 2×1、戒指/项链 1×1。
  for(const [slot,col,row] of [['weapon','1/3','1/5'],['offhand','7/9','1/5'],['helmet','4/6','1/3'],
    ['body','4/6','3/6'],['gloves','1/3','5/7'],['boots','7/9','5/7'],['belt','4/6','6/7'],
    ['amulet','6/7','1/2'],['ring1','3/4','6/7'],['ring2','6/7','6/7']])
    assert.match(css,new RegExp(`\\.slot-${slot}\\{grid-column:${col.replace('/','\\/')};grid-row:${row.replace('/','\\/')}\\}`),slot);
  // 药剂 5 格：每格 1×2 cell，居中成行。
  assert.match(css,/\.poe-left-column \.flask-slots\{justify-content:center;gap:2px\}/);
  assert.match(css,/\.poe-left-column \.flask-slot\{flex:0 0 var\(--cell\);max-width:var\(--cell\);height:calc\(2\*var\(--cell\) \+ 2px\)/);
  assert.match(css,/\.poe-bag\{width:100%/);
  assert.match(css,/\.poe-stash\{min-width:0\}/);
  assert.match(css,/@media\(max-width:1100px\)\{\.poe-inventory\{grid-template-columns:minmax\(0,1fr\)/);
});

test('锻造页布局：左列同宽显式定值、右列占剩余、窄屏单列铸造在上',()=>{
  assert.match(css,/\.craft-layout\{--cell:48px;display:grid;grid-template-columns:minmax\(0,602px\) minmax\(0,1fr\)/);
  assert.doesNotMatch(css,/\.craft-layout\{[^}]*grid-template-columns:auto/);
  assert.match(css,/\.craft-left\{min-width:0\}/);
  assert.match(css,/\.craft-left \.poe-inventory\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css,/@media\(max-width:1100px\)\{\.craft-layout\{grid-template-columns:minmax\(0,1fr\)\}\.craft-right\{order:-1\}\}/);
});
