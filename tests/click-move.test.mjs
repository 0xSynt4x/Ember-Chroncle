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

test('右键菜单保留工坊/洗练/出售入口',()=>{
  assert.ok(app.includes("addEventListener('contextmenu'"),'右键菜单');
  assert.ok(app.includes("btn('open-craft','前往工坊（洗练）')"),'装备工坊入口');
  assert.ok(app.includes("btn('flask-inspect','洗练药剂')"),'药剂洗练入口');
  assert.ok(app.includes("btn('map-select','放入地图仪（加工/开启）')"),'地图加工入口');
  assert.ok(app.includes("btn('salvage','出售'"),'出售入口');
});
