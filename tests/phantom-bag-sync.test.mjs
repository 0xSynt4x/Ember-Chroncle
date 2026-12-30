import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {repairDuplicateEntities} from '../src/ui/held-slot.mjs';

const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');

// 2026-12-31 user report: green amulet icon in the bag grid, no hover
// popup, gone after refresh. Root cause family: the entity left state
// (filter sweep-sale / save-time dedupe) while its DOM card stayed, so
// hover lookup by data-id found nothing and only a full re-render
// (refresh) cleared the phantom.
test('行囊同步按节点列表对账，重复 data-id 节点全部清理',()=>{
  assert.ok(app.includes('const list=cards.get(entry.id);'),'每 entry 认领一个节点');
  assert.ok(app.includes('for(const list of cards.values())for(const card of list)card.remove();'),
    '未认领节点（含同 id 多余节点）全部删除');
  assert.ok(!app.includes('el=>[el.dataset.id,el]'),'不再用 Map 单值吞重复节点');
  assert.ok(app.includes('card.style.cssText=entry.place;'),'已有节点同步格位样式');
});

test('行囊同步触发看库存签名，不只盯 retained 计数',()=>{
  assert.ok(app.includes('function bagSignature()'),'库存签名函数');
  assert.ok(app.includes('const signature=bagSignature(),bagChanged=signature!==seenBagSignature;'),
    'updateLive 按签名变化同步');
  assert.ok(!app.includes('seenRetained'),'retained 触发口径已删');
});

test('过滤器补卖与保存去重后同步行囊 DOM',()=>{
  const filterSyncs=app.match(/else syncInventory\(\);showLootFilter\(\)/g)||[];
  assert.ok(filterSyncs.length>=3,'导入/保存确认/开关保护后同步');
  const selectSyncs=app.match(/else syncInventory\(\);\}\n    showLootFilter\(\);return;/g)||[];
  assert.equal(selectSyncs.length,2,'预设/玩家过滤器下拉选择后同步');
  assert.ok(app.includes('if(repaired>0)syncInventory();'),'保存去重删件后同步');
});

test('拖放提交失败回滚后刷新界面，不留已恢复卡片残影',()=>{
  assert.ok(app.includes('else if(d.held){unstageHeld(state,d.held);'),'失败先回滚手持实体');
  assert.ok(app.includes('refreshMoveSurface();}'),'回滚后刷新移动界面清残影');
});

test('保存去重保留第一份，删后续同 id 副本',()=>{
  const amulet={id:'amulet-1',slot:'amulet'};
  const state={equipment:{amulet:null},inventory:[amulet,{...amulet}],
    stash:[{...amulet}],flaskBag:[],maps:[],flasks:[]};
  assert.equal(repairDuplicateEntities(state),2);
  assert.deepEqual(state.inventory,[amulet]);
  assert.deepEqual(state.stash,[]);
});
