import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame} from '../src/core/engine.mjs';
import {wardrobe,bagSettingsPanel} from '../src/items/wardrobe.mjs';

const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
const filters={rarity:'all',slot:'all',query:'',stashPage:1,bagPage:1,stashCols:12};
const render=(s,f=filters)=>wardrobe(s,f,[],{
  esc:String,icon:name=>`<svg data-icon="${name}"></svg>`,slotIcon:()=>'',flaskRow:'',flasks:[],flaskCell:()=>'',flaskCount:0,
});

test('药剂位只占 1×2 格：无充能数/阈值数值，设置是小按钮',()=>{
  // 尺寸：宽 1 格、高 2 格（与行囊药剂占格一致）
  assert.match(css,/\.flask-slot\{[^}]*flex:1 1 0;min-width:0;max-width:64px;aspect-ratio:1\/2/);
  // 设置小按钮同装备锁定：16px、半透明、悬停显形
  assert.match(css,/\.flask-settings-btn\{position:absolute;top:1px;right:1px;[^}]*width:16px;height:16px/);
  assert.match(css,/\.flask-slot:hover \.flask-settings-btn/);
  // 药剂行渲染不再输出充能数、阈值百分比与「设置」文字
  const row=app.slice(app.indexOf('function flaskRow()'),app.indexOf('function filteredBagFlasks()'));
  assert.doesNotMatch(row,/flask-charges|<span>设置<\/span>|<b>\$\{slot\.threshold/);
  assert.match(row,/data-action="flask-settings"/);
  assert.match(row,/flask-mode-badge/,'喝药逻辑只留小图标');
  assert.doesNotMatch(css,/\.flask-charges/);
});

test('药剂设置弹窗紧凑：无大瓶身/说明行，只有逻辑牌+液面滑杆',()=>{
  const fn=app.slice(app.indexOf('function showFlaskSettings'),app.indexOf('function showBagSettings'));
  assert.doesNotMatch(fn,/flask-settings-bottle|flask-settings-meta|flask-settings-now|flaskBottle/);
  assert.match(fn,/flask-mode-tiles/);
  assert.match(fn,/flask-gauge-slider/);
  assert.match(css,/dialog:has\(\.flask-settings\),dialog:has\(\.bag-settings-panel\)\{inline-size:min\(460px/);
});

test('行囊卡片去掉：本体页签+设置按钮，功能全在设置弹窗',()=>{
  const s=createGame('ranger',41);
  const html=render(s);
  assert.match(html,/bag-bar-compact/);
  assert.match(html,/data-action="bag-settings"[^>]*aria-label="行囊设置"/);
  assert.doesNotMatch(html,/bag-settings-btn filtered/,'无筛选时不亮点');
  for(const gone of ['bag-head','bag-title','自动出售','批量出售','id="bag-search"'])
    assert.ok(!html.includes(gone),`行囊本体不应再有 ${gone}`);
  const filtered=render(s,{...filters,rarity:'rare'});
  assert.match(filtered,/bag-settings-btn filtered/);
  const panel=bagSettingsPanel(s,filters,[],{
    esc:String,icon:name=>`<svg data-icon="${name}"></svg>`,
    lootControl:()=>'<button data-action="loot-filter-open">过滤器</button>',flaskCount:0,
  });
  for(const needle of ['过滤器','出售全部','data-action="salvage-bulk"','data-action="bag-organize"','data-action="legends"',
    'data-action="filter"','id="bag-search"','id="bag-count"','id="bag-results"'])
    assert.ok(panel.includes(needle),`设置弹窗缺 ${needle}`);
  // 弹窗动作接线：打开、筛选刷新、齿轮防拖拽
  assert.match(app,/case 'bag-settings':showBagSettings\(\)/);
  assert.match(app,/closest\?\.\('\.item-menu,\.flask-settings-btn'\)/);
});

test('药剂在行囊格子里不显示字：无名称、无品质文字',()=>{
  const cell=app.slice(app.indexOf('function flaskBagCell'),app.indexOf('function showFlask'));
  assert.doesNotMatch(cell,/flask-bag-name/);
  assert.match(cell,/flaskBottle\(f,1,false,\{quality:false\}\)/);
  assert.doesNotMatch(css,/\.flask-bag-name/);
});
