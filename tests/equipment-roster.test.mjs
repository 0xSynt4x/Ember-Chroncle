import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,perform,getStats,advanceGame,serializeGame,deserializeGame,equipmentDropChance,previewEquipment} from '../src/core/engine.mjs';
import {CharacterStore,CHARACTER_KEY,CHARACTER_SCHEMA} from '../src/core/character-store.mjs';

const roundtrip=s=>deserializeGame(serializeGame(s));
const memoryStorage=()=>{
  const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
};

test('either ring base equips in either hand, swaps safely and keeps its base through saves',()=>{
  const s=createGame('ranger',718),rings=[generateItem(s,1,'rare','ring1'),generateItem(s,1,'rare','ring1'),generateItem(s,1,'rare','ring2')];
  s.inventory.push(...rings);
  assert.ok(perform(s,'equip',{id:rings[0].id,slot:'ring2'}).ok);
  assert.equal(s.equipment.ring2,rings[0]);assert.equal(s.equipment.ring1,null);
  assert.ok(perform(s,'equip',{id:rings[1].id}).ok);assert.equal(s.equipment.ring1,rings[1]);
  const preview=previewEquipment(s,rings[2],'ring2');
  assert.ok(perform(s,'equip',{id:rings[2].id,slot:'ring2'}).ok);
  assert.deepEqual(getStats(s),preview);assert.deepEqual(s.inventory,[rings[0]]);
  const restored=roundtrip(s);assert.equal(restored.equipment.ring1.slot,'ring1');assert.equal(restored.equipment.ring2.slot,'ring2');
  assert.ok(perform(restored,'equip',{id:rings[0].id,slot:'ring2'}).ok);
  const cross=roundtrip(restored);assert.equal(cross.equipment.ring2.slot,'ring1');assert.deepEqual(cross.equipment.ring2.implicit,rings[0].implicit);
  const before=structuredClone(s);assert.equal(perform(s,'equip',{id:rings[0].id,slot:'body'}).ok,false);assert.deepEqual(s,before);
});

test('unequip preserves item identity, health ratio and rejects a full bag atomically',()=>{
  const s=createGame('witch',98),body=generateItem(s,1,'rare','body');s.inventory.push(body);perform(s,'equip',{id:body.id});
  s.playerHp=getStats(s).maxHp*.6;
  assert.ok(perform(s,'unequip',{id:body.id}).ok);assert.equal(s.equipment.body,null);assert.equal(s.inventory[0],body);
  assert.ok(Math.abs(s.playerHp/getStats(s).maxHp-.6)<1e-10);assert.equal(body.drop,false);
  for(let i=s.inventory.length;i<s.inventoryLimit;i++)s.inventory.push(generateItem(s,1,'normal','boots'));
  const before=structuredClone(s);assert.equal(perform(s,'unequip',{id:s.equipment.weapon.id}).ok,false);assert.deepEqual(s,before);
  assert.equal(perform(s,'unequip',{id:body.id}).ok,false);assert.doesNotThrow(()=>roundtrip(s));
});

test('weapon removal pauses combat, saves empty hands, and re-equipping restores skill progress',()=>{
  const s=createGame('shadow',98),weapon=s.equipment.weapon,gemInstanceId=weapon.sockets.gemIds[0];
  s.running=true;s.gemInstances[gemInstanceId].xp=10;
  assert.ok(perform(s,'unequip',{id:weapon.id}).ok);assert.equal(s.running,false);assert.equal(getStats(s).dps,0);
  assert.equal(perform(s,'toggle').ok,false);advanceGame(s,10);assert.equal(s.kills,0);
  const restored=roundtrip(s);assert.equal(restored.equipment.weapon,null);assert.equal(restored.gemInstances[gemInstanceId].xp,10);
  assert.ok(perform(restored,'equip',{id:weapon.id}).ok);assert.ok(getStats(restored).dps>0);assert.equal(restored.gemInstances[gemInstanceId].xp,10);
  assert.ok(perform(restored,'toggle').ok);advanceGame(restored,30);assert.ok(restored.kills>0);
});

test('wearable drop probabilities are reduced again, including boss and quantity caps',()=>{
  for(const quantity of [0,.2,1,3,10])assert.ok(Math.abs(equipmentDropChance(false,quantity)-Math.min(.16,.068*(1+quantity))/5)<1e-12);
  assert.equal(equipmentDropChance(true),.04);
  assert.equal(equipmentDropChance(true,10),.04);
});

test('actual normal and boss kills use multi-roll drops and third-boss conditional rarity',()=>{
  const s=createGame('ranger',721);s.level=100;s.running=true;
  const counts=[];
  for(const isBoss of [false,true]){
    let drops=0,thirdDrops=0;
    for(let n=0;n<4000;n++){
      s.inventory=[];s.enemy={name:'掉落测试',hp:0,maxHp:1,damage:0,interval:2,isBoss,ailments:[]};advanceGame(s,.25);
      drops+=s.inventory.length;
      if(isBoss&&s.bossKills%3===0&&s.inventory.length){thirdDrops++;assert.ok(s.inventory.every(i=>['rare','unique'].includes(i.rarity)));}
    }
    counts.push(drops);if(isBoss)assert.ok(thirdDrops>0);
  }
  assert.ok(counts[0]>30&&counts[0]<110,JSON.stringify(counts)); // multi-roll drops
  assert.ok(counts[1]>250&&counts[1]<450,JSON.stringify(counts)); // boss 3 equipment rolls
  assert.equal(s.currency.chaos,0);assert.equal(s.currency.exalt,0);assert.equal(s.currency.divine,0);
});

test('new roster starts independently and leaves incompatible older storage untouched',()=>{
  const storage=memoryStorage(),s=createGame('warrior',1);s.currency.chaos=789;s.lastSaved=Date.now()-60000;
  s.version=5;const raw=JSON.stringify(s),oldRoster=JSON.stringify({version:1,characters:[{id:'old',name:'旧角色',save:raw}]});
  storage.setItem('ember-chronicle-v5',raw);storage.setItem('ember-chronicle-characters-v1',oldRoster);
  const store=new CharacterStore(storage);assert.equal(store.characters.length,0);
  assert.equal(storage.getItem('ember-chronicle-v5'),raw);assert.equal(storage.getItem('ember-chronicle-characters-v1'),oldRoster);
  const id=store.create(createGame('warrior',1));assert.equal(new CharacterStore(storage).characters[0].id,id);
  assert.equal(JSON.parse(storage.getItem(CHARACTER_KEY)).version,CHARACTER_SCHEMA);
});

test('new characters, switching, saving and deleting preserve each other independently',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),a=createGame('ranger',1),b=createGame('witch',2);
  a.currency.chaos=140;const aid=store.create(a),bid=store.create(b);assert.notEqual(aid,bid);
  const current=store.load(aid);current.currency.chaos=700;store.save(aid,current);
  const reloaded=new CharacterStore(storage);assert.equal(reloaded.load(aid).currency.chaos,700);assert.equal(reloaded.load(bid).currency.chaos,0);
  assert.equal(reloaded.load(bid).classId,'witch');assert.equal(reloaded.characters.length,2);
  reloaded.remove(bid);assert.equal(new CharacterStore(storage).load(aid).currency.chaos,700);assert.throws(()=>reloaded.load(bid));
});

test('a corrupt character is preserved without preventing healthy characters from loading',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),id=store.create(createGame());
  const roster=JSON.parse(storage.getItem(CHARACTER_KEY));roster.characters.push({id:'bad',name:'损坏角色',save:'invalid'});storage.setItem(CHARACTER_KEY,JSON.stringify(roster));
  const loaded=new CharacterStore(storage);assert.throws(()=>loaded.load('bad'));assert.equal(loaded.load(id).level,1);
  loaded.save(id,createGame());assert.equal(JSON.parse(storage.getItem(CHARACTER_KEY)).characters[1].save,'invalid');
});

test('storage failures leave the existing roster and characters unchanged',()=>{
  const storage=memoryStorage(),store=new CharacterStore(storage),s=createGame(),id=store.create(s),before=structuredClone(store.characters);
  storage.setItem=()=>{throw Error('quota');};
  for(const operation of [()=>store.create(s),()=>store.save(id,s),()=>store.remove(id)]){assert.throws(operation);assert.deepEqual(store.characters,before);}
});
