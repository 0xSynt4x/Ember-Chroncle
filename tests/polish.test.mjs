import test from 'node:test';
import assert from 'node:assert/strict';
import {CLASSES,SLOTS,SKILLS,SUPPORTS,TREE_NODES} from '../src/core/data.mjs';
import {createGame,generateItem,getStats,perform,advanceGame,claimOffline,craftPreflight,lootReplacementTarget} from '../src/core/engine.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {canSupport} from '../src/skills/skill-data.mjs';
import {CLASS_START_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {CharacterStore,CHARACTER_KEY,CHARACTER_SCHEMA} from '../src/core/character-store.mjs';
import {createTestGame} from './helpers.mjs';
import {linkSupports,setGemInstanceProgress} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const pathTo=(classId,target)=>{
  const map=new Map(TREE_NODES.map(n=>[n.id,n])),queue=[[CLASS_START_NODES[classId]]],seen=new Set(queue[0]);
  for(let i=0;i<queue.length;i++){const path=queue[i],last=path.at(-1);if(last===target)return path.slice(1);for(const id of map.get(last).connections)if(!seen.has(id)){seen.add(id);queue.push([...path,id]);}}
  throw Error('unreachable');
};

// Supports only count while socketed in the main link; set the skill first,
// then link real instances (optionally at a trained level/quality).
function link(s,skillId,supports,progress={}){
  s.skillId=skillId;
  linkSupports(s,supports);
  for(const [id,fields] of Object.entries(progress))setGemInstanceProgress(s,id,fields);
  return s;
}

test('damage-added supports use PoB effectiveness rather than flat percentages',()=>{
  const s=createGame('scion',31);s.level=100;
  equipGemAttributes(s);link(s,s.skillId,['added-cold'],{'added-cold':{level:20}});
  const b=supportBonuses(s),actorLevel=70,eff=(3.885209+.360246*(actorLevel-1))*.58050000667572*(1+.035900000482798)**(actorLevel-1);
  assert.equal(b.addedCold.min,Math.round(eff*.8));assert.equal(b.addedCold.max,Math.round(eff*1.2));
  assert.equal(canSupport(SUPPORTS.find(g=>g.id==='added-cold'),SKILLS.find(g=>g.id==='fireball')),true);
  setGemInstanceProgress(s,'added-cold',{quality:20});assert.equal(supportBonuses(s).increased.cold,.1);
  link(s,'cleave',['added-fire'],{'added-fire':{level:20}});assert.equal(supportBonuses(s).physicalToFire,.39);
});

test('typed more multipliers do not leak across damage types or into hits from DoT supports',()=>{
  const s=createGame('scion',33);s.level=70;
  equipGemAttributes(s);link(s,'fireball',['elemental-focus']);
  const elemental=getStats(s);link(s,'fireball',[]);const plain=getStats(s);
  assert.ok(elemental.damageParts.fire>plain.damageParts.fire);assert.equal(elemental.damageParts.physical,plain.damageParts.physical);
  link(s,'fireball',['controlled']);const controlled=getStats(s);assert.ok(controlled.damageParts.fire>plain.damageParts.fire);assert.ok(Math.abs(controlled.critChance-plain.critChance*.2)<1e-9);
  s.equipment.weapon=generateItem(s,1,'normal','weapon','bow');
  link(s,'poison',['swift-affliction']);
  const swift=supportBonuses(s);assert.equal(swift.duration,.75);assert.ok(swift.dotMore>1);assert.equal(swift.damage,1);
  assert.equal(canSupport(SUPPORTS.find(g=>g.id==='brutality'),SKILLS.find(g=>g.id==='fireball')),true);
});

test('physical and elemental more multipliers stay in their damage channels',()=>{
  const s=createGame('scion',34);s.level=70;
  equipGemAttributes(s);link(s,'cleave',['added-lightning'],{'added-lightning':{level:20}});
  const flat=getStats(s);link(s,'cleave',['added-lightning','melee-physical'],{'melee-physical':{level:20}});const melee=getStats(s);
  assert.ok(melee.damageParts.physical>flat.damageParts.physical);assert.equal(melee.damageParts.lightning,flat.damageParts.lightning);
  link(s,'cleave',['added-lightning','elemental-focus']);const focus=getStats(s);assert.ok(focus.damageParts.lightning>flat.damageParts.lightning);assert.equal(focus.damageParts.physical,flat.damageParts.physical);
});

test('repeat supports speed up actions and model their repeats separately',()=>{
  const s=createGame('scion',35);s.level=70;equipGemAttributes(s);link(s,'fireball',['echo']);const echo=getStats(s);assert.equal(echo.supportRepeats,2);assert.ok(echo.interval<SKILLS.find(g=>g.id==='fireball').interval);
  link(s,'cleave',['multistrike']);const strike=getStats(s);assert.equal(strike.supportRepeats,3);assert.ok(strike.interval<SKILLS.find(g=>g.id==='cleave').interval);assert.equal(canSupport(SUPPORTS.find(g=>g.id==='multistrike'),SKILLS.find(g=>g.id==='cyclone')),false);
});

test('craft preflight is shared and explains unusable augmentation before spending',()=>{
  const s=createTestGame('ranger',41),weapon=s.equipment.weapon;s.currency.augment=1;s.gold=10000;
  assert.match(craftPreflight(s,weapon,'augment'),/魔法/);const before=structuredClone(s);
  assert.equal(perform(s,'craft',{id:weapon.id,currency:'augment'}).ok,false);assert.deepEqual(s,before);
  const magic=s.inventory.find(i=>i.rarity==='magic');if(magic.prefixes.length+magic.suffixes.length===2)magic.suffixes.pop();assert.equal(craftPreflight(s,magic,'augment'),null);
});

test('protected items resist manual/bulk salvage and cannot be overflow replacements',()=>{
  const s=createTestGame('ranger',43),protectedItem=s.inventory[0];protectedItem.protected=true;
  const gold=s.gold;assert.equal(perform(s,'salvage',{id:protectedItem.id}).ok,false);assert.equal(s.gold,gold);
  const summary=perform(s,'salvage-bulk');assert.ok(summary.ok);assert.equal(s.inventory.includes(protectedItem),true);assert.ok(summary.message.includes('保护'));
  const newer=generateItem(s,100,'rare',protectedItem.slot),weak=generateItem(s,1,'normal',protectedItem.slot);weak.drop=true;weak.protected=true;
  assert.equal(lootReplacementTarget([protectedItem,weak],newer),-1);
});

test('offline summary distinguishes drops, retained items, salvage, replacements and protected exclusions',()=>{
  const s=createGame('duelist',47);s.level=100;for(const {id}of SLOTS)s.equipment[id]=generateItem(s,100,'rare',id,id==='weapon'?'sword':undefined);s.running=true;s.autoFlask=false;
  const first=claimOffline(s,28800);assert.ok(first.drops>=first.retained);assert.ok(first.salvaged>=0);assert.ok(first.replacements>=0);assert.ok(first.protected>=0);assert.equal(first.items,s.inventory.length);
});

test('talent route is a preview-only shortest path from any allocated node',()=>{
  const s=createGame('shadow',53),target=pathTo(s.classId,'warrior-1-10').at(-1),before=structuredClone(s),route=shortestTalentRoute(s.allocated,s.classId,target);
  assert.deepEqual(s,before);assert.deepEqual(route,pathTo(s.classId,target));assert.equal(shortestTalentRoute(s.allocated,s.classId,CLASS_START_NODES[s.classId]).length,0);
});

test('roster names trim, validate and update without rewriting character saves',()=>{
  const values=new Map(),store=new CharacterStore({getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)}),id=store.create(createGame('scion',59),'  暮火  ');
  assert.equal(store.characters.find(c=>c.id===id).name,'暮火');const save=store.characters[0].save;
  assert.equal(store.rename(id,'  雨后  ').name,'雨后');assert.equal(store.characters[0].save,save);assert.equal(CHARACTER_KEY,'ember-chronicle-characters-v2');assert.equal(CHARACTER_SCHEMA,2);
  assert.throws(()=>store.rename(id,'   '),/名称/);assert.throws(()=>store.rename(id,'x'.repeat(26)),/名称/);
});

test('combat telemetry counts actual health loss rather than overkill and stays bounded',()=>{
  const s=createGame('scion',61);s.level=100;for(const {id}of SLOTS)if(!s.equipment[id])s.equipment[id]=generateItem(s,1,'normal',id,id==='weapon'?'sword':undefined);
  equipGemAttributes(s);link(s,'heavy',[]);s.running=true;s.enemy={name:'一滴血靶子',hp:1,maxHp:1,damage:0,interval:10,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,startedAt:0};
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=getStats(s).interval;
  for(let i=0;i<20&&!s.combatTelemetry.length;i++)advanceGame(s,.25);
  const telemetry=s.combatTelemetry.at(-1);assert.ok(telemetry);assert.ok(telemetry.direct<=1);assert.ok(telemetry.total<=1);assert.ok(telemetry.dps<=4);
  assert.ok(s.combatTelemetry.length<=8);
});
