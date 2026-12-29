import test from 'node:test';
import assert from 'node:assert/strict';
import {SLOTS,ZONES,ACT_FINAL_ZONES} from '../src/core/data.mjs';
import {CLASS_RULES,WEAPON_TYPES} from '../src/core/class-rules.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {createGame,generateItem,perform,advanceGame,claimOffline,serializeGame,deserializeGame,bulkSalvagePlan} from '../src/core/engine.mjs';
import {ensureBounties,bountyOptions,claimBounty} from '../src/game/bounty.mjs';
import {bountyView} from '../src/ui/hunt-view.mjs';

const first={zoneId:ACT_FINAL_ZONES[0],kind:'first',slot:'boots'};
const repeat={...first,kind:'repeat'};
function claim(s,p){
  const result=claimBounty(s,p,generateItem);
  assert.ok(result.ok,result.message);
  return s.inventory.at(-1);
}
function reject(s,p,pattern){
  const before=structuredClone(s);
  const result=claimBounty(s,p,()=>assert.fail('rejected claims must not roll an item'));
  assert.equal(result.ok,false);assert.match(result.message,pattern);assert.deepEqual(s,before);
}

test('legacy counters unlock first rewards retroactively and previews never grant or roll anything',()=>{
  const s=createGame('ranger',40);delete s.bounties;s.bosses[ACT_FINAL_ZONES[0]]=5;
  const before=structuredClone(s),offers=bountyOptions(s);
  assert.equal(offers.length,10);assert.deepEqual(s,before);
  assert.equal(offers[0].canFirst,true);assert.equal(offers[0].marks,5);assert.equal(offers[0].canRepeat,true);
  assert.ok(offers.slice(1).every(o=>!o.unlocked&&!o.canFirst&&!o.canRepeat));
  ensureBounties(s);assert.deepEqual(bountyOptions(s),offers);
  s.autoSalvage='rare';const item=claim(s,first);
  assert.equal(item.slot,'boots');assert.equal(item.level,9);assert.equal(item.rarity,'magic');assert.equal(item.drop,false);
  assert.equal('gold' in s,false);assert.equal(s.seed,before.seed);assert.equal(s.sequence,before.sequence+1);
  assert.deepEqual(s.lootStats,before.lootStats);assert.deepEqual(s.currency,before.currency);
  assert.equal(bulkSalvagePlan(s).count,0);assert.equal(bountyOptions(s)[0].marks,5);
  reject(s,first,/已领取/);
});

test('all twelve areas pay once for free and charge only the advertised local marks on each repeat',()=>{
  const s=createGame('witch',12);s.level=100;s.highestZone=s.bosses.length-1;s.riftTier=30;
  for(const [index,id] of ACT_FINAL_ZONES.entries()){
    const level=ZONES[id].level;
    const marks=index<3?4:index<7?8:12;
    s.bosses[id]=2*marks+1;
    const offer=bountyOptions(s)[index],slot=SLOTS[index%SLOTS.length].id;
    assert.equal(offer.markCost,marks);assert.equal('goldCost' in offer,false);assert.ok(offer.canFirst&&offer.canRepeat);
    for(const kind of ['repeat','first','repeat']){
      const item=claim(s,{zoneId:id,kind,slot,rarity:'unique',itemLevel:100,markCost:0});
      assert.equal(item.level,level+2);assert.equal(item.slot,slot);assert.equal(item.rarity,index<3?'magic':'rare');
    }
    const after=bountyOptions(s)[index];assert.equal(after.marks,1);assert.ok(!after.canFirst&&!after.canRepeat);
    assert.equal(s.bosses[id],2*marks+1);
    reject(s,{...repeat,zoneId:id},/印记/);
  }
  assert.equal(new Set(s.inventory.map(i=>i.id)).size,30);
  const loaded=deserializeGame(serializeGame(s));assert.deepEqual(bountyOptions(loaded),bountyOptions(s));
  assert.deepEqual(loaded.inventory,s.inventory);
});

test('all classes can target every weapon type, defaulting to the equipped type or class starter',()=>{
  const onyx=basesFor('amulet').find(base=>base.english==='Onyx Amulet');
  for(const [classId,rule] of Object.entries(CLASS_RULES)){
    const s=createGame(classId,123);s.level=20;s.bosses[ACT_FINAL_ZONES[0]]=4*(Object.keys(WEAPON_TYPES).length+2);
    const amulet=applyBase(generateItem(s,20,'normal','amulet'),onyx);
    s.inventory.push(amulet);
    assert.ok(perform(s,'equip',{id:amulet.id}).ok);
    const weapon={...repeat,slot:'weapon'};
    for(const weaponType of Object.keys(WEAPON_TYPES)){
      const item=claim(s,{...weapon,weaponType});assert.equal(item.weaponType,weaponType);
    }
    assert.equal(claim(s,weapon).weaponType,rule.weapon);
    assert.ok(perform(s,'unequip',{id:s.equipment.weapon.id}).ok);
    assert.equal(claim(s,{...weapon,kind:'first'}).weaponType,rule.weapon);
  }
});

test('locked, malformed, unrelated, incompatible and unaffordable requests fail atomically',()=>{
  const s=createGame('ranger',42);delete s.bounties;
  reject(s,first,/先击败/);s.bosses[ACT_FINAL_ZONES[0]]=999;s.bosses[s.bosses.length-1]=11;
  for(const zoneId of [-1,12,.1,'0',null,NaN])reject(s,{...first,zoneId},/无效/);
  reject(s,{...first,kind:'free'},/无效/);reject(s,{...first,slot:'ring'},/部位/);
  reject(s,{...first,weaponType:'bow'},/主手/);reject(s,{...first,slot:'weapon',weaponType:'gun'},/武器类别/);
  reject(s,{...repeat,zoneId:s.bosses.length-1},/印记/);
  s.bosses[s.bosses.length-1]++;const late={...repeat,zoneId:s.bosses.length-1};
  assert.equal(claim(s,late).level,s.level+8);assert.equal(bountyOptions(s)[0].marks,999);
});

test('full bags reject both kinds before consuming anything, even with automatic salvage enabled',()=>{
  const s=createGame('scion',99);s.bosses[ACT_FINAL_ZONES[0]]=4;s.autoSalvage='rare';
  for(let i=0;i<s.inventoryLimit;i++)s.inventory.push(generateItem(s,1,'normal','boots'));
  const offer=bountyOptions(s)[0];assert.ok(offer.full&&!offer.canFirst&&!offer.canRepeat);
  reject(s,first,/行囊已满/);reject(s,repeat,/行囊已满/);
  s.inventory.pop();claim(s,repeat);assert.equal(s.inventory.length,s.inventoryLimit);
  reject(s,first,/行囊已满/);s.inventory.pop();claim(s,first);
});

test('save validation rejects forged claims and overspent marks; absent records are safe to initialize twice',()=>{
  const s=createGame('ranger',40);delete s.bounties;s.bosses[ACT_FINAL_ZONES[0]]=4;
  ensureBounties(s);claim(s,repeat);ensureBounties(s);assert.equal(bountyOptions(s)[0].marks,0);
  for(const bad of [null,{},[],s.bounties.slice(1),[...s.bounties,null]])assert.throws(()=>ensureBounties({...s,bounties:bad}),/悬赏/);
  for(const bad of [null,{}, {firstClaimed:1,redeemed:0},{firstClaimed:true,redeemed:0},
    ...[-1,.1,'1',1,NaN,Infinity].map(redeemed=>({firstClaimed:false,redeemed}))]){
    const invalid=structuredClone(s);invalid.bounties[1]=bad;assert.throws(()=>ensureBounties(invalid),/悬赏/);
  }
  s.bounties[0].redeemed++;assert.throws(()=>ensureBounties(s),/悬赏/);
});

test('the engine migrates old saves, logs only successful claims and blocks tampered reward histories on load',()=>{
  const old=createGame('warrior',68);delete old.bounties;old.bosses[ACT_FINAL_ZONES[0]]=4;old.highestZone=ACT_FINAL_ZONES[0]+1;
  const s=deserializeGame(serializeGame(old));assert.equal(s.bounties.length,138);
  assert.ok(perform(s,'bounty',first).ok);assert.match(s.log.at(-1).text,/首通奖励/);
  const before=structuredClone(s);assert.equal(perform(s,'bounty',first).ok,false);assert.deepEqual(s,before);
  assert.ok(perform(s,'bounty',repeat).ok);assert.equal(bountyOptions(s)[0].marks,0);
  const loaded=deserializeGame(serializeGame(s));assert.deepEqual(loaded.bounties,s.bounties);
  loaded.bounties[ACT_FINAL_ZONES[0]].redeemed++;assert.throws(()=>deserializeGame(serializeGame(loaded)),/悬赏/);
});

test('map and expedition bosses count without paying campaign marks; a rift pays one at base reward level',()=>{
  const s=createGame('ranger',76);s.level=100;s.highestZone=s.bosses.length-1;s.bosses[s.bosses.length-1]=11;s.currency.chaos=3;
  assert.ok(perform(s,'map-buy').ok);assert.ok(perform(s,'map-start',{id:s.maps[0].id}).ok);
  s.activeMap.kills=39;
  function finishBoss(){
    s.enemy={name:'测试首领',hp:0,maxHp:1,damage:0,interval:10,isBoss:true};
    s.attackTimer=2;advanceGame(s,.25);
  }
  finishBoss();assert.equal(s.activeMap,null);assert.equal(bountyOptions(s)[9].marks,11);assert.equal(s.bossKills,1);
  assert.ok(perform(s,'expedition',{action:'start',route:'safe'}).ok);
  s.expedition.run.kills=9;finishBoss();assert.equal(s.bossKills,2);assert.equal(bountyOptions(s)[9].marks,11);
  assert.ok(perform(s,'expedition',{action:'return'}).ok);
  assert.ok(perform(s,'rift',{tier:30}).ok);s.running=true;finishBoss();assert.equal(s.bossKills,3);
  const offers=bountyOptions(s);assert.equal(offers[9].marks,12);assert.ok(offers[9].canRepeat);
  assert.ok(offers.slice(0,9).every(o=>o.marks===0));
  assert.equal(claim(s,{...repeat,zoneId:s.bosses.length-1}).level,69);assert.equal(bountyOptions(s)[9].marks,0);
});

test('the bounty dialog defaults to the latest pending area and submits only the displayed choices',()=>{
  const s=createGame('ranger',85);s.bosses[ACT_FINAL_ZONES[0]]=5;s.bosses[ACT_FINAL_ZONES[1]]=1;
  s.equipment.weapon=generateItem(s,1,'normal','weapon','claw');
  const before=structuredClone(s),view=bountyView(s);
  assert.match(view.body,/<option value="32" selected/);assert.match(view.body,/<option value="claw" selected/);
  assert.match(view.body,/<option value="axe"/);assert.match(view.actions,/data-zone-id="32"/);
  assert.match(view.actions,/data-weapon-type="claw"/);assert.match(view.actions,/data-kind="repeat" disabled/);
  const other=bountyView(s,String(ACT_FINAL_ZONES[0]),'ring2','bow');assert.match(other.actions,/data-zone-id="13" data-slot="ring2"/);
  assert.doesNotMatch(other.body+other.actions,/bounty-weapon|data-weapon-type| disabled/);
  assert.match(bountyView(s,ACT_FINAL_ZONES[0],'weapon','dagger').actions,/data-weapon-type="dagger"/);
  assert.match(bountyView(s,ACT_FINAL_ZONES[0],'weapon','axe').actions,/data-weapon-type="axe"/);assert.deepEqual(s,before);
  s.inventoryLimit=0;const full=bountyView(s,ACT_FINAL_ZONES[0]);assert.match(full.body,/行囊已满/);assert.equal(full.actions.match(/ disabled/g).length,2);
});

test('offline and online boss kills bank the same marks, with no automatic claims or combat RNG drift',()=>{
  const a=createGame('duelist',971);a.running=true;a.autoAdvance=true;a.level=100;a.zoneKills[ACT_FINAL_ZONES[0]]=19;a.zoneId=a.highestZone=ACT_FINAL_ZONES[0];ensureBounties(a);
  const b=structuredClone(a);claimOffline(a,480);
  for(let frame=0;frame<1920;frame++)advanceGame(b,.25);
  assert.deepEqual(a,b);assert.ok(a.bosses[ACT_FINAL_ZONES[0]]>=1);
  assert.equal(bountyOptions(a)[0].marks,a.bosses[ACT_FINAL_ZONES[0]]);assert.ok(bountyOptions(a)[0].canFirst);
  const c=structuredClone(a);assert.deepEqual(claim(a,first),claim(c,first));
  advanceGame(a,120);advanceGame(b,120);
  for(const key of ['seed','kills','bosses','xp','currency','enemy','lootStats'])assert.deepEqual(a[key],b[key]);
});
