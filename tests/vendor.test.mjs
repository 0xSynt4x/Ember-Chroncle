import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {createGame,generateItem,perform,bulkSalvagePlan,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {vendorValue,sellItems} from '../src/items/vendor.mjs';
import {baseDefinition} from '../src/items/item-bases.mjs';

const setItems=(s,level,quality=0)=>{
  const items=['weapon','offhand','helmet','body','gloves','boots','belt','amulet','ring1','ring2']
    .map(slot=>{const item=generateItem(s,level,'rare',slot);item.drop=true;item.quality=quality;return item;});
  // A two-handed weapon completes the set alone; drop the offhand then.
  return baseDefinition(items[0])?.twoHanded?items.filter(i=>i.slot!=='offhand'):items;
};

test('socket and shard currencies exist and socket crafting consumes them',()=>{
  for(const id of ['jeweller','fusing','chromatic','transmute-shard','alteration-shard','alchemy-shard'])
    assert.ok(CURRENCIES.some(c=>c.id===id),id);
  const s=createGame('shadow',41);s.level=100;
  s.currency.jeweller=2;s.currency.fusing=2;s.currency.chromatic=2;
  const weapon=s.equipment.weapon;
  // Socket orbs reroll through currency crafting; the deterministic
  // add/paint channel is gone.
  assert.equal(perform(s,'socket',{id:'add'}).ok,false);
  assert.ok(perform(s,'craft',{id:weapon.id,currency:'jeweller'}).ok);
  assert.ok(weapon.sockets.colors.length>=1);
  assert.equal(s.currency.jeweller,1);
  assert.ok(perform(s,'craft',{id:weapon.id,currency:'chromatic'}).ok);
  assert.equal(s.currency.chromatic,1);
  // Socket orbs apply directly to gear on the forge page (2026-12-28).
  const item=generateItem(s,68,'rare','body');s.inventory=[item];
  assert.equal(perform(s,'craft',{id:item.id,currency:'jeweller'}).ok,true);
  assert.equal(s.currency.jeweller,0);
});

test('full rare set pays chance/chaos/regal by lowest item level, quality set doubles',()=>{
  const s=createGame('shadow',43);
  assert.deepEqual(vendorValue(setItems(s,50)).gains,{chance:1});
  assert.deepEqual(vendorValue(setItems(s,68)).gains,{chaos:1});
  assert.deepEqual(vendorValue(setItems(s,80)).gains,{regal:1});
  assert.deepEqual(vendorValue(setItems(s,68,20)).gains,{chaos:2});
  const mixed=setItems(s,80);mixed[0].level=59;
  assert.deepEqual(vendorValue(mixed).gains,{chance:1});
});

test('bulk sell preview shows gains and selling a set pays a chaos orb',()=>{
  const s=createGame('shadow',47);
  s.inventory=setItems(s,68);
  const plan=bulkSalvagePlan(s);
  assert.equal(plan.count,s.inventory.length);
  assert.deepEqual(plan.gains,{chaos:1});
  assert.match(plan.gainsText,/混沌石/);
  const result=perform(s,'salvage-bulk',{ids:plan.ids});
  assert.ok(result.ok,result.message);
  assert.match(result.message,/批量出售 \d+ 件.*混沌石/);
  assert.equal(s.currency.chaos,1);
  assert.equal(s.inventory.length,0);
});

test('socket recipes: six-link fusings (3.19), six sockets jewellers, RGB chromatic',()=>{
  const s=createGame('shadow',53);
  const body=generateItem(s,68,'rare','body');
  body.sockets={colors:['红','绿','蓝','红','绿','蓝'],gemIds:Array(6).fill(null),linkGroups:[[0,1,2,3,4,5]]};
  const value=vendorValue([body]);
  assert.equal(value.gains.fusing,20);
  assert.equal(value.gains.divine,undefined);
  assert.equal(value.gains.jeweller,7);
  assert.equal(value.gains.chromatic,1);
  body.corrupted=true;
  const corrupted=vendorValue([body]);
  assert.equal(corrupted.gains.divine,undefined);
  assert.equal(corrupted.gains.fusing,20);
  assert.equal(corrupted.gains['vaal-shard'],undefined); // 瓦尔碎片不存在（2026-12-31 去掉）
});

test('quality 20 pays quality currency; rarity pays shards and 20 shards merge',()=>{
  const s=createGame('shadow',59);
  const weapon=generateItem(s,68,'normal','weapon');weapon.quality=20;
  assert.equal(vendorValue([weapon]).gains.whetstone,1);
  const armour=generateItem(s,68,'normal','body');armour.quality=20;
  assert.equal(vendorValue([armour]).gains.armourer,1);
  const normal=generateItem(s,68,'normal','helmet');
  assert.equal(vendorValue([normal]).gains['transmute-shard'],1);
  const unique=generateItem(s,68,'unique','helmet');
  assert.equal(vendorValue([unique]).gains['alchemy-shard'],5);
  s.currency['alteration-shard']=19;
  const magic=generateItem(s,68,'magic','boots');magic.drop=true;s.inventory=[magic];
  const result=perform(s,'salvage',{id:magic.id});
  assert.ok(result.ok,result.message);
  assert.equal(s.currency.alteration,1);
  assert.ok(s.currency['alteration-shard']<20);
});

test('auto-sell pays vendor value and save round-trips new currencies',()=>{
  const s=createGame('shadow',61);
  const sold=sellItems(s,[generateItem(s,68,'normal','helmet')]);
  assert.equal(sold.gains['transmute-shard'],1);
  s.currency.jeweller=3;s.currency['vaal-shard']=7; // 存量旧字段
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(loaded.currency.jeweller,3);
  assert.equal(loaded.currency['vaal-shard'],undefined); // 读档忽略不报错
  assert.equal(Object.keys(loaded.currency).length,CURRENCIES.length);
});
