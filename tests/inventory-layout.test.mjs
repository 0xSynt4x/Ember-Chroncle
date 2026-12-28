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
  assert.match(css,/\.poe-left-column \.paper-doll\{width:100%/);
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
