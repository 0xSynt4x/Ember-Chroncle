import test from 'node:test';
import assert from 'node:assert/strict';
import {beginHeld,restoreHeld,stageHeld,unstageHeld,repairDuplicateEntities}
  from '../src/ui/held-slot.mjs';

const item=(id,pos={page:0,x:0,y:0})=>({id,name:id,slot:'ring',pos});
const base=()=>({equipment:{weapon:null,ring:item('ring1')},
  inventory:[item('bag1',{page:0,x:2,y:0})],stash:[item('stash1')],
  flaskBag:[{id:'flask1',baseId:'life',name:'生命药剂',pos:{page:0,x:4,y:0}}],
  flasks:[{flask:{id:'flask2',baseId:'life',name:'生命药剂'},charges:7,mode:'life'}],
  maps:[{id:'map1'}],gemInstances:{gem1:{id:'gem1',definitionId:'viper'}},
  sharedGemInstances:{}});

test('pickup removes entity from origin, cancel restores exact place',()=>{
  const s=base();
  const held=beginHeld(s,{kind:'item',id:'stash1'});
  assert.equal(s.stash.length,0);
  assert.equal(held.item.id,'stash1');
  restoreHeld(s,held);
  assert.deepEqual(s.stash.map(i=>i.id),['stash1']);
  const equip=beginHeld(s,{kind:'item',id:'ring1'});
  assert.equal(s.equipment.ring,null);
  restoreHeld(s,equip);
  assert.equal(s.equipment.ring.id,'ring1');
});

test('flask slot config travels and restores, stage/unstage one copy',()=>{
  const s=base();
  const held=beginHeld(s,{kind:'flask',id:'flask2'});
  assert.equal(s.flasks[0].flask,null);
  stageHeld(s,held);
  assert.equal(s.flaskBag.filter(f=>f.id==='flask2').length,1);
  unstageHeld(s,held);
  assert.equal(s.flaskBag.some(f=>f.id==='flask2'),false);
  restoreHeld(s,held);
  assert.equal(s.flasks[0].flask.id,'flask2');
  assert.equal(s.flasks[0].charges,7);
});

test('socket gem pickup clears socket, cancel re-sockets',()=>{
  const s=base();
  s.equipment.weapon={id:'bow',sockets:{colors:['g'],gemIds:['gem1']}};
  const held=beginHeld(s,{kind:'gem',id:'gem1',from:'socket',itemId:'bow',index:0});
  assert.equal(s.equipment.weapon.sockets.gemIds[0],null);
  restoreHeld(s,held);
  assert.equal(s.equipment.weapon.sockets.gemIds[0],'gem1');
});

test('duplicate repair keeps first container copy only',()=>{
  const s=base();
  s.inventory.push(s.stash[0]);
  s.flaskBag.push(s.flasks[0].flask);
  assert.equal(repairDuplicateEntities(s),2);
  assert.equal(s.inventory.some(i=>i.id==='stash1'),true);
  assert.equal(s.stash.length,0);
  assert.equal(s.flasks[0].flask,null);
});
