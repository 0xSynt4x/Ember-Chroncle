import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,bulkSalvagePlan,lootReplacementTarget,
  serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {gridCell} from '../src/items/wardrobe.mjs';
import {baseDefinition} from '../src/items/item-bases.mjs';

const esc=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const drop=(s,level,rarity,slot)=>{const item=generateItem(s,level,rarity,slot);item.drop=true;return item;};

test('equipment cell carries a small lock button with hover tip',()=>{
  const s=createGame('shadow',71);
  const item=drop(s,68,'rare','body');s.inventory=[item];
  const unlocked=gridCell(s,item,esc);
  assert.match(unlocked,/class="item-lock" data-action="protect"/);
  assert.match(unlocked,/data-tip="锁定"/);
  assert.match(unlocked,/aria-pressed="false"/);
  item.protected=true;
  const locked=gridCell(s,item,esc);
  assert.match(locked,/class="item-lock locked" data-action="protect"/);
  assert.match(locked,/data-tip="解锁"/);
  assert.match(locked,/aria-pressed="true"/);
});

test('lock toggles via protect action and survives save round-trip',()=>{
  const s=createGame('shadow',73);
  const item=drop(s,68,'rare','helmet');s.inventory=[item];
  const stashed=drop(s,68,'magic','boots');s.stash=[stashed];
  assert.ok(perform(s,'protect',{id:item.id}).ok);
  assert.equal(item.protected,true);
  assert.ok(perform(s,'protect',{id:stashed.id}).ok);
  assert.equal(stashed.protected,true);
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(loaded.inventory[0].protected,true);
  assert.equal(loaded.stash[0].protected,true);
  assert.ok(perform(s,'protect',{id:item.id}).ok);
  assert.equal(item.protected,false);
});

test('locked gear stays out of bulk sell and overflow replacement',()=>{
  const s=createGame('shadow',79);
  const locked=drop(s,68,'rare','body');locked.protected=true;
  const free=drop(s,68,'rare','helmet');
  s.inventory=[locked,free];
  const plan=bulkSalvagePlan(s);
  assert.deepEqual(plan.ids,[free.id]);
  assert.equal(plan.protected,1);
  assert.equal(perform(s,'salvage',{id:locked.id}).ok,false);
  const incoming=drop(s,100,'unique','body');
  assert.equal(lootReplacementTarget([locked],incoming),-1);
  const result=perform(s,'salvage-bulk',{ids:plan.ids});
  assert.ok(result.ok,result.message);
  assert.deepEqual(s.inventory.map(i=>i.id),[locked.id]);
});

test('quality gear enters bulk sell so a 20% quality rare set pays double',()=>{
  const s=createGame('shadow',83);
  const items=['weapon','offhand','helmet','body','gloves','boots','belt','amulet','ring1','ring2']
    .map(slot=>{const item=drop(s,68,'rare',slot);item.quality=20;return item;});
  s.inventory=baseDefinition(items[0])?.twoHanded?items.filter(i=>i.slot!=='offhand'):items;
  const plan=bulkSalvagePlan(s);
  assert.equal(plan.count,s.inventory.length);
  assert.equal(plan.crafted,0);
  assert.deepEqual(plan.gains,{chaos:2});
  const result=perform(s,'salvage-bulk',{ids:plan.ids});
  assert.ok(result.ok,result.message);
  assert.equal(s.currency.chaos,2);
  assert.equal(s.inventory.length,0);
});

test('crafted gear still stays out of bulk sell even with quality',()=>{
  const s=createGame('shadow',89);
  const corrupted=drop(s,68,'rare','body');corrupted.quality=20;corrupted.corrupted=true;
  const qualityOnly=drop(s,68,'rare','helmet');qualityOnly.quality=13;
  s.inventory=[corrupted,qualityOnly];
  const plan=bulkSalvagePlan(s);
  assert.deepEqual(plan.ids,[qualityOnly.id]);
  assert.equal(plan.crafted,1);
});
