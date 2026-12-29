import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createGame,generateItem,perform,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {wardrobe,bagItems,itemDetail} from '../src/items/wardrobe.mjs';
import {bagPageCount,stashPageCount,addGridPage,bagCells} from '../src/ui/bag-grid.mjs';
import {bagItemLimit,effectiveBagLimit,moveItem} from '../src/items/grid-layout.mjs';
import {sellPreview} from '../src/items/shop.mjs';
import {shopView} from '../src/ui/shop-view.mjs';

const filters={rarity:'all',slot:'all',query:'',stashPage:1,bagPage:1,stashCols:12};
const render=(s,extra={})=>wardrobe(s,filters,bagItems(s,filters),{
  esc:String,icon:()=>'',slotIcon:()=>'',flaskRow:'<section>FLASK-ROW</section>',
  flasks:[],flaskCell:()=>'',flaskCount:0,...extra,
});
const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');

test('旧存档 4 页扩 8 页，加页数持久化',()=>{
  const s=createGame('ranger',41);
  delete s.gridPages; // 旧存档无此字段
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(bagPageCount(loaded),8);
  assert.equal(stashPageCount(loaded),8);
  assert.deepEqual(loaded.gridPages,{bag:8,stash:8},'读时写回，下次存档带上');
  assert.equal(addGridPage(loaded,'bag').pages,9);
  assert.equal(addGridPage(loaded,'stash').pages,9);
  assert.equal(addGridPage(loaded,'stash').pages,10);
  const reloaded=deserializeGame(serializeGame(loaded));
  assert.equal(bagPageCount(reloaded),9,'行囊加页数读档保留');
  assert.equal(stashPageCount(reloaded),10,'仓库加页数读档保留');
  assert.equal(bagCells(reloaded),12*8*9,'格数随加页增长');
  // 溢出物品页数不被加页数盖住；非法值钳制。
  reloaded.gridPages={bag:2,stash:9999};
  assert.equal(bagPageCount(reloaded),8);
  assert.equal(stashPageCount(reloaded),128);
});

test('行囊页：￥ 在设置左侧、左栏留白、页签箭头滚动+加页',()=>{
  const s=createGame('ranger',42);
  const html=render(s);
  const yen=html.indexOf('data-action="shopbag-toggle"');
  const settings=html.indexOf('data-action="bag-settings"');
  assert.ok(yen>=0&&settings>yen,'￥ 应在行囊设置按钮左侧');
  assert.match(html,/class="shopbag-yen"[^>]*>￥<\/button>/);
  const row=html.indexOf('FLASK-ROW'),spacer=html.indexOf('shopbag-spacer'),bag=html.indexOf('poe-bag');
  assert.ok(row>=0&&spacer>row&&bag>spacer,'留白在药剂行与行囊之间（左栏中间）');
  assert.equal((html.match(/data-action="shopbag-scroll"/g)||[]).length,4,'行囊/仓库各一对滚动箭头');
  assert.match(html,/data-action="shopbag-add-page" data-id="bag"/);
  assert.match(html,/data-action="shopbag-add-page" data-id="stash"/);
  assert.match(html,/data-shopbag-tabs="bag-page"/);
  assert.match(html,/data-shopbag-tabs="stash-page"/);
  assert.match(html,/class="poe-grid stash-grid"/,'默认右侧是仓库');
  // PC 对齐：左栏拉伸同高 + spacer 弹性撑开；页签横滚不换行。
  assert.match(css,/@media\(min-width:1101px\)\{\s*\.shopbag-wardrobe\{align-items:stretch\}/);
  assert.match(css,/\.shopbag-spacer\{display:block;flex:1 1 auto;min-height:calc\(2\*var\(--cell\)\)/);
  assert.match(css,/\.shopbag-tabs\{[^}]*flex-wrap:nowrap;overflow-x:auto/);
});

test('￥ 打开后右侧仓库区换成商店，铸造页无 ￥ 无留白',()=>{
  const s=createGame('ranger',43);
  const shop=shopView(s,{attr:'all',kind:'all',query:''},null,'');
  const html=render(s,{shopOpen:true,rightHtml:shop});
  assert.match(html,/class="poe-stash shopbag-shop" aria-label="商店"/);
  assert.match(html,/￥ 商店/);
  assert.doesNotMatch(html,/stash-grid/,'商店打开时仓库区被整体替换');
  assert.match(html,/shopbag-yen active/);
  assert.match(html,/拖入出售 · <kbd>Ctrl<\/kbd> 点击直售/,'柜台说明含 Ctrl 直售');
  const craft=render(s,{hideStash:true});
  assert.doesNotMatch(craft,/shopbag-toggle|shopbag-spacer|shopbag-shop/);
});

test('商店去弹窗去独立导航，只能行囊出售',()=>{
  assert.doesNotMatch(app,/shop-dialog|shop-open|openShop|closeShop/);
  assert.doesNotMatch(app,/\['shop','coin','商店'\]/,'导航无商店项');
  assert.match(app,/case 'shopbag-toggle':toggleShop\(\)/);
  assert.match(app,/case 'shopbag-add-page':/);
  assert.match(app,/kind==='shop'.*d\.from==='bag'/,'柜台只收行囊来源');
  assert.match(app,/只能从行囊出售，仓库\/已装备的先取出或卸下/);
  const s=createGame('ranger',44);
  const inBag=generateItem(s,20,'rare','helmet');s.inventory.push(inBag);
  assert.equal(sellPreview(s,inBag.id).ok,true,'行囊可售');
  const inStash=generateItem(s,20,'rare','boots');s.stash.push(inStash);
  assert.equal(sellPreview(s,inStash.id).ok,false,'仓库不可售');
  assert.equal(perform(s,'shop-sell',{id:inStash.id}).ok,false);
  assert.equal(sellPreview(s,s.equipment.weapon.id).ok,false,'已装备不可售');
  // 详情弹窗：仓库物品无出售按钮，行囊物品有。
  const stashDetail=itemDetail(s,inStash,undefined,String,{detail:true});
  assert.doesNotMatch(stashDetail.actions,/data-action="salvage"/);
  const bagDetail=itemDetail(s,inBag,undefined,String,{detail:true});
  assert.match(bagDetail.actions,/data-action="salvage"/);
});

test('行囊容量随页数走：8 页 192 件，加页 +24，满后加页可继续拾取',()=>{
  const s=createGame('ranger',45);
  assert.equal(bagItemLimit(s),192,'8 页 × 24 件/页（旧 4 页 96 件口径）');
  assert.equal(s.inventoryLimit,192,'建角同步上限');
  assert.equal(effectiveBagLimit(s),192);
  // Fill the bag to the 8-page limit with 1x1 rings.
  const ring=id=>({id,slot:'ring1',name:id,rarity:'normal',level:1});
  for(let i=0;i<192;i++)s.inventory.push(ring('fill-'+i));
  const extra=ring('extra');extra.pos={page:0,x:0,y:0};s.stash.push(extra);
  assert.equal(moveItem(s,'extra','bag',{page:8,x:0,y:0}).ok,false,'192 件已满，取出被拒');
  assert.equal(addGridPage(s,'bag').pages,9);
  assert.equal(s.inventoryLimit,216,'加页同步上限 +24');
  assert.equal(effectiveBagLimit(s),216);
  assert.equal(moveItem(s,'extra','bag',{page:8,x:0,y:0}).ok,true,'加页后新页可拾取');
  assert.equal(s.inventory.length,193);
});

test('超过旧 96 件上限的行囊可存读，旧存档上限按页数刷新',()=>{
  const s=createGame('ranger',46);
  for(let i=0;i<120;i++)s.inventory.push(generateItem(s,1,'normal','boots'));
  const raw=JSON.parse(serializeGame(s));
  raw.inventoryLimit=96;          // 修复前存档的旧上限
  raw.gridPages={bag:9,stash:8};  // 玩家已加过一页
  const loaded=deserializeGame(JSON.stringify(raw));
  assert.equal(loaded.inventory.length,120,'120 件不再被旧 96 校验拒绝');
  assert.equal(loaded.inventoryLimit,216,'读档按 9 页刷新上限');
  assert.equal(effectiveBagLimit(loaded),216);
});
