import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
const wardrobe=readFileSync(new URL('../src/items/wardrobe.mjs',import.meta.url),'utf8');
const hover=readFileSync(new URL('../src/ui/equipment-hover.mjs',import.meta.url),'utf8');

test('点击装备/药剂/地图是移动，没有点击详情页',()=>{
  assert.ok(!app.includes('function showItem('),'详情页入口已删（showItemDetail 是悬停详情）');
  assert.ok(!app.includes("case 'item':"),'无 item 点击详情分发');
  assert.ok(!wardrobe.includes('data-action="item"'),'行囊/仓库/纸娃娃无点击详情');
  assert.ok(!app.includes('data-action="flask-inspect" data-id'),'药剂点击不打开详情');
  assert.ok(app.includes('data-drag-map='),'地图可拿起');
  assert.ok(app.includes('data-drop="map-device"'),'地图可放到地图仪');
  assert.ok(app.includes('function pickUp'),'单击拿起');
  assert.ok(app.includes('heldState===d'),'第二次点击放下');
  assert.ok(app.includes("document.body.classList.add('item-held')"),'拿起跟随鼠标');
});

test('悬停对比保留，拿起时不弹悬停',()=>{
  assert.ok(wardrobe.includes('data-hover-item'),'装备悬停标记');
  assert.ok(hover.includes('[data-hover-item]'),'悬停对比选择器');
  assert.ok(hover.includes("classList.contains('item-held')"),'拿起时抑制悬停');
});

test('右键菜单锁定替工坊，保留洗练/出售入口',()=>{
  assert.ok(app.includes("addEventListener('contextmenu'"),'右键菜单');
  assert.ok(app.includes("rows=btn('protect',item.protected?'解锁':'锁定')"),'装备菜单首项锁定');
  assert.ok(!app.includes("btn('open-craft','工坊')"),'右键工坊已去掉');
  assert.ok(!app.includes('item-lock')&&!wardrobe.includes('item-lock'),'格子小锁按钮已去掉');
  assert.ok(app.includes("btn('flask-inspect','洗练')"),'药剂洗练入口');
  assert.ok(app.includes("btn('map-select','地图仪')"),'地图加工入口');
  assert.ok(app.includes("btn('salvage','出售'"),'出售入口');
});

const styles=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const shopView=readFileSync(new URL('../src/ui/shop-view.mjs',import.meta.url),'utf8');

test('拿起挂光标：占格尺寸归一、原位为空、预览对齐克隆左上角',()=>{
  assert.ok(app.includes('function referenceCell()'),'参照格宽实测');
  assert.ok(app.includes('itemSize(d.item)'),'克隆按占格尺寸');
  assert.ok(app.includes('function markDragSource(d)'),'原位标记可重渲染重标');
  assert.ok(styles.includes('.grid-cell-wrap.drag-source')&&styles.includes('visibility:hidden'),'原位隐藏不留残影');
  assert.ok(!styles.includes('.drag-source{opacity:'),'无半透明残影口径');
  assert.ok(app.includes('e.clientX-(dragState?.grabX||0)'),'预览按克隆左上角对齐');
});

test('互换上手与无效留手照原版',()=>{
  assert.ok(app.includes('function pickupSwapped(swap,e)'),'被换下件回到光标');
  assert.ok(app.includes("d.swapPickup={kind:'item',id:old.id}"),'装备位换装上手');
  assert.ok(app.includes("d.swapPickup={kind:'flask',id:old.id}"),'药剂位换装上手');
  assert.ok(app.includes('cell.verdict.conflicts?.[0]'),'格阵交换上手');
  assert.ok(app.includes("heldState=d;document.body.classList.add('item-held')"),'拖拽无效松手留手');
  assert.ok(app.includes('点回原位放下'),'点回原装备位放下');
});

test('商店出售窗件拿起放出后退出清单，药剂也可拿起',()=>{
  assert.ok(app.includes("zone==='shop'?'shop'"),'出售窗来源识别');
  assert.ok(app.includes('const unstage='),'放出窗外退出清单');
  assert.ok(shopView.includes('data-drag-flask='),'出售窗药剂可拿起');
});
