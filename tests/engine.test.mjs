import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSES,SKILLS,SLOTS,TREE_NODES,ZONES,CURRENCIES} from '../src/core/data.mjs';
import {perform,getStats,advanceGame,generateItem,serializeGame,deserializeGame,claimOffline,passivePoints,xpForLevel,itemPotential,monsterStats} from '../src/core/engine.mjs';
import {createTestGame as createGame} from './helpers.mjs';
import {makePobMod,pobMod,pobModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {affixesHaveGroupConflict} from '../src/items/affix-groups.mjs';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';

test('content has seven classes, twenty-one ascendancies and a fully connected large tree',()=>{
  assert.equal(CLASSES.length,7);assert.equal(CLASSES.flatMap(c=>c.ascendancies).length,21);assert.equal(SKILLS.length,76+Object.keys(POB_ACTIVE_ADAPTERS).length+19+2);assert.equal(SKILLS.some(skill=>skill.id==='pob-fire-trap'),true);assert.equal(ZONES.length,138);assert.ok(TREE_NODES.length>200);
  for(const gem of MINION_GEM_DATA.filter(gem=>gem.id!=='holy-strike'))assert.ok(SKILLS.some(skill=>skill.id===(gem.id==='summon-skeletons'?'summon':gem.id)),gem.id);assert.equal(SKILLS.some(skill=>skill.id==='holy-strike'),false);
  const map=new Map(TREE_NODES.map(n=>[n.id,n]));assert.equal(map.size,TREE_NODES.length);
  const seen=new Set(['start-warrior']),queue=['start-warrior'];while(queue.length){const n=map.get(queue.shift());for(const id of n.connections){assert.ok(map.get(id)?.connections.includes(n.id));if(!seen.has(id)){seen.add(id);queue.push(id);}}}assert.equal(seen.size,TREE_NODES.length);
});
test('2,000 generated items obey affix limits, no duplicate groups and level-tier gates',()=>{
  const s=createGame('ranger',725);
  for(let i=0;i<2000;i++){
    const level=1+i%100,item=generateItem(s,level,['normal','magic','rare'][i%3]);
    assert.ok(Array.isArray(item.implicits));assert.deepEqual(item.implicit,item.implicits[0]||null);
    for(const side of ['prefixes','suffixes']){
      assert.ok(item[side].length<=3);
      for(const a of item[side]){
        assert.ok(pobMod(a.id).level<=level);
        assert.ok(validatePobMod(item,side,a));
      }
    }
    const all=[...item.prefixes,...item.suffixes];assert.equal(new Set(all.map(a=>a.group)).size,all.length);
    if(item.rarity==='magic'){assert.ok(item.prefixes.length<=1);assert.ok(item.suffixes.length<=1);}
    if(item.rarity==='normal')assert.equal(item.prefixes.length+item.suffixes.length,0);
  }
});
test('crafting preserves implicit, respects rarity and prevents currency loss on rejected actions',()=>{
  const s=createGame('ranger',42),item=s.inventory.find(i=>i.rarity==='normal'),implicit=structuredClone(item.implicit);
  const before=s.currency.chaos;assert.equal(perform(s,'craft',{id:item.id,currency:'chaos'}).ok,false);assert.equal(s.currency.chaos,before);
  assert.ok(perform(s,'craft',{id:item.id,currency:'transmute'}).ok);assert.equal(item.rarity,'magic');assert.ok([1,2].includes(item.prefixes.length+item.suffixes.length));
  assert.equal(perform(s,'craft',{id:item.id,currency:'alchemy'}).ok,false);
  assert.ok(perform(s,'craft',{id:item.id,currency:'scour'}).ok);s.currency.exalt=4;
  assert.ok(perform(s,'craft',{id:item.id,currency:'alchemy'}).ok);assert.equal(item.rarity,'rare');assert.ok(item.prefixes.length>=2&&item.prefixes.length<=3);assert.ok(item.suffixes.length>=2&&item.suffixes.length<=3);
  while(item.prefixes.length+item.suffixes.length<6)assert.ok(perform(s,'craft',{id:item.id,currency:'exalt'}).ok);
  const exalts=s.currency.exalt;assert.equal(perform(s,'craft',{id:item.id,currency:'exalt'}).ok,false);assert.equal(s.currency.exalt,exalts);
  assert.ok(perform(s,'craft',{id:item.id,currency:'chaos'}).ok);assert.deepEqual(item.implicit,implicit);
  assert.ok(perform(s,'craft',{id:item.id,currency:'scour'}).ok);assert.equal(item.rarity,'normal');assert.equal(item.prefixes.length+item.suffixes.length,0);assert.deepEqual(item.implicit,implicit);
});
test('alchemy on a normal item rolls four to six affixes without a guaranteed advantage',()=>{
  const s=createGame('ranger',712);s.currency.alchemy=100;let minimum=6,maximum=0;
  for(let i=0;i<100;i++){const item=generateItem(s,20,'normal');s.inventory=[item];perform(s,'craft',{id:item.id,currency:'alchemy'});const count=item.prefixes.length+item.suffixes.length;minimum=Math.min(minimum,count);maximum=Math.max(maximum,count);}
  assert.equal(minimum,4);assert.equal(maximum,6);
});
test('exalted crafting fills missing affixes without overflowing or duplicates',()=>{
  const s=createGame('ranger',123);s.currency.exalt=1000;
  for(let i=0;i<100;i++){
    const item=generateItem(s,30,'rare');s.inventory=[item];
    while(item.prefixes.length+item.suffixes.length<6)assert.ok(perform(s,'craft',{id:item.id,currency:'exalt'}).ok);
    assert.equal(item.prefixes.length,3);assert.equal(item.suffixes.length,3);assert.equal(new Set(item.prefixes.map(a=>a.group)).size,3);assert.equal(new Set(item.suffixes.map(a=>a.group)).size,3);
  }
});
test('equipment changes actual stats; level restriction and salvage prevent duplication',()=>{
  const s=createGame('ranger',42),item=s.inventory[0],count=s.inventory.length,before=getStats(s);
  assert.ok(perform(s,'equip',{id:item.id}).ok);assert.equal(s.inventory.length,count);assert.notDeepEqual(getStats(s),before);assert.equal(s.equipment.weapon.id,item.id);
  assert.equal(perform(s,'salvage',{id:item.id}).ok,false);
  const old=s.inventory.find(i=>i.slot==='weapon');assert.ok(perform(s,'salvage',{id:old.id}).ok);assert.ok(Object.values(s.currency).some(n=>n>0),'vendor sale pays currency');assert.equal('gold' in s,false);assert.equal(perform(s,'salvage',{id:old.id}).ok,false);
  const high=generateItem(s,50,'rare');s.inventory.push(high);assert.equal(perform(s,'equip',{id:high.id}).ok,false);
});
test('passives require adjacency, consume a point and can be refunded',()=>{
  const s=createGame('warrior',11);s.level=4;const hp=getStats(s).maxHp;assert.equal(passivePoints(s),3);
  assert.equal(perform(s,'allocate',{nodeId:'warrior-1-10'}).ok,false);
  for(const nodeId of ['pob-50904','pob-22627','pob-15868'])assert.ok(perform(s,'allocate',{nodeId}).ok);
  assert.equal(passivePoints(s),0);assert.ok(getStats(s).maxHp>hp);
  assert.match(perform(s,'allocate',{nodeId:'pob-50264'}).message,/天赋点不足/);
  s.currency.regret=3;assert.ok(perform(s,'refund').ok);assert.equal(passivePoints(s),3);assert.equal(getStats(s).maxHp,hp);
});
test('paid respec and equipment switching preserve HP ratio; class changes are rejected',()=>{
  const s=createGame('ranger',42);s.level=2;s.playerHp=getStats(s).maxHp*.25;s.currency.regret=20;
  const ratio=()=>s.playerHp/getStats(s).maxHp;
  for(let i=0;i<10;i++){
    assert.ok(perform(s,'allocate',{nodeId:'pob-39821'}).ok);assert.ok(Math.abs(ratio()-.25)<1e-10);
    assert.ok(perform(s,'refund').ok);assert.equal(perform(s,'class',{classId:'witch'}).ok,false);assert.equal(s.classId,'ranger');
    perform(s,'equip',{id:s.inventory.find(item=>item.slot==='weapon').id});assert.ok(Math.abs(ratio()-.25)<1e-10);
  }
});
test('auto combat awards XP, loot, boss kills and unlocks a zone; pausing freezes progress',()=>{
  const s=createGame('ranger',123);assert.equal(perform(s,'zone',{zoneId:1}).ok,false);
  const initial=serializeGame(s);advanceGame(s,600);assert.equal(s.kills,0);assert.equal(s.elapsed,0);
  perform(s,'toggle');advanceGame(s,600);assert.ok(s.kills>=10);assert.ok(s.bossKills>0);assert.ok(s.level>1);assert.ok(s.highestZone>=1);assert.ok(s.gems.split.xp>0);assert.ok(s.inventory.length>9);
  assert.ok(perform(s,'zone',{zoneId:1}).ok);perform(s,'toggle');const kills=s.kills;advanceGame(s,600);assert.equal(s.kills,kills);assert.notEqual(serializeGame(s),initial);
});
test('death recovers automatically and no negative HP escapes',()=>{
  const s=createGame('ranger',321);s.zoneId=s.bosses.length-1;s.highestZone=s.bosses.length-1;s.running=true;advanceGame(s,120);assert.ok(s.deaths>0);assert.ok(s.playerHp>=0);assert.ok(s.recovery>=0&&s.recovery<=8);
});
test('inventory caps at the page limit and overflow is salvaged; auto salvage preserves existing items',()=>{
  // Bag is 8 pages x 24 = 192 (2026-12-29 定版); tier auto-sell keeps
  // T3+ uniques and the full-bag buffer keeps the best magic/rare pieces.
  const s=createGame('ranger',14);perform(s,'autoSalvage');const original=new Set(s.inventory.map(i=>i.id));s.running=true;advanceGame(s,3600);
  assert.equal(s.inventoryLimit,192);
  assert.ok(s.inventory.length<=s.inventoryLimit);for(const id of original)assert.ok(s.inventory.some(i=>i.id===id));
  for(const item of s.inventory.filter(i=>!original.has(i.id)))assert.ok(['magic','rare','unique'].includes(item.rarity),item.rarity);
});
test('offline capped at eight hours, equivalent to quarter-second online simulation',()=>{
  const a=createGame('ranger',71),b=structuredClone(a);a.running=true;b.running=true;
  const summary=claimOffline(a,3600);assert.equal(summary.seconds,3600);advanceGame(b,3600);assert.deepEqual(a,b);
  const c=createGame('ranger',41);const paused=claimOffline(c,1000);assert.equal(paused.kills,0);assert.equal(paused.seconds,0);
  const d=createGame('ranger',75),e=structuredClone(d);d.running=e.running=true;advanceGame(d,60);for(let i=0;i<240;i++)advanceGame(e,.25);assert.deepEqual(d,e);
});
test('simulation is independent of frame rate, including fractional frames',()=>{
  const a=createGame('ranger',99),b=structuredClone(a);a.running=b.running=true;
  advanceGame(a,60);for(let i=0;i<3600;i++)advanceGame(b,1/60);
  assert.equal(a.kills,b.kills);assert.equal(a.xp,b.xp);assert.equal(a.playerHp,b.playerHp);assert.deepEqual(a.inventory,b.inventory);assert.equal(a.seed,b.seed);assert.equal(a.elapsed,b.elapsed);
});
test('endgame rifts require final boss, scale enemies and have a bounded tier',()=>{
  const s=createGame('ranger',42);assert.equal(perform(s,'rift',{tier:1}).ok,false);
  s.bosses[s.bosses.length-1]=1;s.highestZone=s.bosses.length-1;assert.ok(perform(s,'rift',{tier:1}).ok);assert.equal(s.zoneId,11);s.running=true;advanceGame(s,.25);assert.ok(s.enemy);
  // Spawned pack hp also carries rarity/pack multipliers, so tier scaling
  // is pinned on monsterStats itself rather than two random encounters.
  assert.ok(monsterStats(ZONES[11],false,2).maxHp>monsterStats(ZONES[11],false,1).maxHp);
  assert.ok(monsterStats(ZONES[11],false,2).damage>monsterStats(ZONES[11],false,1).damage);
  assert.ok(perform(s,'rift',{tier:2}).ok);advanceGame(s,.25);assert.ok(s.enemy);
  assert.equal(perform(s,'rift',{tier:31}).ok,false);assert.equal(perform(s,'rift',{tier:-1}).ok,false);
});
test('skills and ascendancies require levels and affect actual combat stats',()=>{
  const s=createGame('witch',42);assert.equal(perform(s,'skill',{skillId:'void'}).ok,false);assert.equal(perform(s,'ascend',{id:'elementalist'}).ok,false);
  s.level=40;assert.ok(perform(s,'ascend',{id:'elementalist'}).ok);assert.equal(s.ascendancy,'elementalist');assert.ok(perform(s,'skill',{skillId:'lightning'}).ok);assert.ok(getStats(s).critChance>.05);assert.equal(perform(s,'ascend',{id:'deadeye'}).ok,false);
});
test('save round trips and rejects malformed, disconnected, unsafe or impossible states',()=>{
  const s=createGame('ranger',42);s.running=true;advanceGame(s,200);const restored=deserializeGame(serializeGame(s));assert.equal(restored.level,s.level);assert.equal(restored.kills,s.kills);assert.deepEqual(restored.inventory,s.inventory);assert.deepEqual(restored.currency,s.currency);
  assert.throws(()=>deserializeGame('garbage'));assert.throws(()=>deserializeGame('{}'));
  for(const mutate of [s=>s.level=101,s=>s.allocated.push('warrior-0-10'),s=>s.allocated.push(s.allocated[0]),s=>s.currency.chaos=-1,s=>s.zoneId=10,s=>s.inventory[0].prefixes.push(...s.inventory[0].prefixes),s=>s.inventory[0].id=s.inventory[1].id,s=>s.running='yes']){
    const invalid=structuredClone(s);mutate(invalid);assert.throws(()=>deserializeGame(serializeGame(invalid)));
  }
});

test('affix tiers keep fixed ranges after unlock and generated gear obeys slots and semantic groups',()=>{
  const s=createGame('ranger',522);
  const body=generateItem(s,1,'normal','body');
  const lifeAt=level=>pobModsForItem({...body,level},'prefixes').find(d=>d.id==='IncreasedLife7');
  assert.equal(lifeAt(43),undefined);
  assert.equal(lifeAt(44).tier,6);
  assert.deepEqual(lifeAt(44).ranges,[{min:100,max:114,step:1}]);
  assert.deepEqual(lifeAt(100).ranges,lifeAt(44).ranges);
  for(let i=0;i<1000;i++){
    const item=generateItem(s,1+i%100,'rare');
    const affixes=[...item.prefixes,...item.suffixes];
    assert.equal(affixesHaveGroupConflict(affixes,a=>pobMod(a.id)),false);
    for(const side of ['prefixes','suffixes'])for(const a of item[side]){
      const def=pobModsForItem(item,side).find(d=>d.id===a.id);
      assert.equal(a.tier,def.tier);
      assert.equal(a.values.length,def.ranges.length);
      def.ranges.forEach(({min,max},i)=>assert.ok(a.values[i]>=min&&a.values[i]<=max));
    }
  }
});
test('crafting consumes only the currency itself, with no fee',()=>{
  const s=createGame('ranger',71),item=generateItem(s,100,'normal');s.inventory=[item];s.currency.alchemy=0;
  const before=structuredClone(s);assert.equal(perform(s,'craft',{id:item.id,currency:'alchemy'}).ok,false);assert.deepEqual(s,before);
  s.currency.alchemy=1;assert.ok(perform(s,'craft',{id:item.id,currency:'alchemy'}).ok);
  assert.equal(s.currency.alchemy,0);assert.equal('gold' in s,false);
  const legacy=structuredClone(s);legacy.gold=12345;legacy.currency.essence=3;legacy.currency.lock=2;
  const loaded=deserializeGame(serializeGame(legacy));
  assert.equal('gold' in loaded,false);assert.equal('essence' in loaded.currency,false);assert.equal('lock' in loaded.currency,false);
  assert.ok(xpForLevel(90)>20*xpForLevel(60));
});
test('full loot buffer improves within slots and protects manual inventory',()=>{
  const s=createGame('ranger',813);s.level=100;s.running=true;
  const protectedIds=s.inventory.map(i=>i.id);
  while(s.inventory.length<s.inventoryLimit){const item=generateItem(s,1,'rare',SLOTS[s.inventory.length%10].id);item.drop=true;s.inventory.push(item);}
  const minima=()=>Object.fromEntries(SLOTS.map(slot=>[slot.id,Math.min(...s.inventory.filter(i=>i.drop&&i.slot===slot.id).map(itemPotential))]));
  const before=minima();advanceGame(s,3600);const after=minima();
  assert.equal(s.inventory.length,s.inventoryLimit);for(const id of protectedIds)assert.ok(s.inventory.some(i=>i.id===id));
  assert.ok(SLOTS.some(slot=>after[slot.id]>before[slot.id]));for(const slot of SLOTS)assert.ok(after[slot.id]>=before[slot.id]);
});
test('third-boss drops, when present, stay rare without bypassing currency level gates',()=>{
  const s=createGame('ranger',321);s.level=100;s.running=true;s.inventory=[];
  // Boss cadence is 20 encounters (2026-12-27 定版): snapshot at the
  // third boss encounter itself, not 20 kills of pack loot earlier.
  while(!(s.bossKills===2&&s.enemy?.isBoss))advanceGame(s,.25);
  const chaos=s.currency.chaos,items=new Set(s.inventory.map(i=>i.id));
  while(s.bossKills<3)advanceGame(s,.25);
  assert.equal(s.currency.chaos,chaos);const drops=s.inventory.filter(i=>!items.has(i.id));assert.ok(drops.length<=1);assert.ok(drops.every(i=>['rare','unique'].includes(i.rarity)));
});
test('old save formats are explicitly rejected',()=>{
  for(const version of [1,2,3,4]){const raw=createGame();raw.version=version;assert.throws(()=>deserializeGame(serializeGame(raw)));}
});
test('new saves reject inflated base/affix values and illegal tiers',()=>{
  const s=createGame('ranger',754);
  for(const mutate of [s=>s.equipment.weapon.base.damage=99999,s=>s.equipment.ring1.implicits[0].value=999,s=>s.inventory[0].prefixes[0].value=99,s=>s.inventory[0].prefixes[0].tier=1]){
    const raw=structuredClone(s);mutate(raw);assert.throws(()=>deserializeGame(serializeGame(raw)));
  }
});
test('level-up healing uses the new maximum and evasion remains useful beyond the soft knee',()=>{
  const s=createGame('ranger',882);s.running=true;s.xp=xpForLevel(1)-1;s.playerHp=1;
  s.enemy={name:'测试目标',hp:1,maxHp:1,damage:0,interval:10,isBoss:false};advanceGame(s,1.25);
  assert.equal(s.level,2);assert.equal(s.playerHp,getStats(s).maxHp);
  s.level=100;equipGemAttributes(s);
  const body=generateItem(s,100,'normal','body');
  applyBase(body,basesFor('body').find(b=>b.id==='pob/body/Full Wyvernscale'),()=>.5);
  s.equipment.body=body;
  const before=getStats(s).evasion;
  assert.ok(before>.35);
  body.rarity='magic';
  body.prefixes=[makePobMod(body,'LocalBaseEvasionRatingAndLife4',()=>.5)];
  const after=getStats(s).evasion;
  assert.ok(after>before&&after<.5);assert.ok(after-before<.07);
});
