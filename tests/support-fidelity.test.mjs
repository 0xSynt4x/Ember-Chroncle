import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats,generateItem,advanceGame,perform} from '../src/core/engine.mjs';
import {SUPPORTS,SKILLS} from '../src/core/data.mjs';
import {canSupport} from '../src/skills/skill-data.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {gemAddedDamageEffectiveness} from '../src/skills/gem-levels.mjs';
import {linkSupports,setGemInstanceProgress} from './support-fixtures.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';

function state(skillId='fireball',supports=[]){
  const s=createGame('scion',991);s.level=100;
  const weapon=generateItem(s,1,'normal','weapon',skill(skillId).weapons[0]);
  weapon.sockets=socketLayoutWithMainLink(['白','白']);
  s.inventory.push(weapon);
  assert.ok(perform(s,'equip',{id:weapon.id}).ok);
  equipGemAttributes(s);
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId===skillId)
    ??createGemInstance(s,skillId);
  const placed=perform(s,'gem-socket',{slot:'weapon',index:0,id:main.id});assert.ok(placed.ok,placed.message);
  linkSupports(s,supports);
  for(const id of [skillId,...supports])setGemInstanceProgress(s,id,{level:20,xp:0});
  return s;
}
const support=id=>SUPPORTS.find(g=>g.id===id);
const skill=id=>SKILLS.find(g=>g.id===id);
const byLevel=(skillId,id,assertValue)=>{
  const s=state(skillId,[id]);
  for(let level=1;level<=20;level++){
    setGemInstanceProgress(s,id,{level,xp:0});assertValue(supportBonuses(s),level);
  }
};

test('PoB level rows and quality are separate, with ordinary enumerable API fields',()=>{
  const s=state('fireball',['controlled']);setGemInstanceProgress(s,'controlled',{level:1,xp:0,quality:1});
  const b=supportBonuses(s);
  assert.equal(b.more.spell,1.25);assert.equal(b.critMore,.2);
  assert.equal(b.increased.spell,0); // .5% quality truncates at Q1
  assert.equal(Object.prototype.propertyIsEnumerable.call(b,'more'),true);
  assert.equal(Object.prototype.propertyIsEnumerable.call(b,'repeatMultipliers'),true);
  setGemInstanceProgress(s,'controlled',{quality:20});assert.equal(supportBonuses(s).increased.spell,.1);
});

test('effectiveness interpolation uses gem requirement or explicit actor override, never player level by default',()=>{
  const s=createGame('scion',991);s.level=8;
  // A Jade Amulet is available at level 5 and supplies the level-1 support's
  // Dexterity requirement without relying on high-level attribute affixes.
  const amulet=generateItem(s,8,'normal','amulet');
  applyBase(amulet,ITEM_BASES.find(base=>base.english==='Jade Amulet'),()=>0);
  s.equipment.amulet=amulet;
  const weapon=generateItem(s,1,'normal','weapon','wand');
  weapon.sockets=socketLayoutWithMainLink(['白','白']);
  s.inventory.push(weapon);assert.ok(perform(s,'equip',{id:weapon.id}).ok);
  const main=Object.values(s.gemInstances).find(instance=>instance.definitionId==='fireball')
    ??createGemInstance(s,'fireball');
  const placed=perform(s,'gem-socket',{slot:'weapon',index:0,id:main.id});assert.ok(placed.ok,placed.message);
  linkSupports(s,['added-cold']);
  const expected=actor=>{
    const steps=actor-1,e=(3.885209+.360246*steps)*.58050000667572*(1+.035900000482798)**steps;
    return {min:Math.round(e*.80000001192093),max:Math.round(e*1.2000000476837)};
  };
  const b=supportBonuses(s);assert.deepEqual(b.addedCold,expected(8));
  s.level=100;assert.deepEqual(supportBonuses(s).addedCold,b.addedCold);
  s.actorLevel=50;assert.deepEqual(supportBonuses(s).addedCold,expected(50));
});

test('typed damage channels and restrictions match the local PoB support definitions',()=>{
  const s=state('cleave',['added-fire','added-cold','added-lightning','brutality']);
  const b=supportBonuses(s);
  assert.equal(b.physicalToFire,.39);assert.equal(b.addedCold.min>0,true);assert.equal(b.addedLightning.max>0,true);
  assert.equal(b.brutality,1);assert.equal(b.more.physical,1+39/100);
  assert.equal(canSupport(support('brutality'),skill('fireball')),true); // legal link; elemental output is suppressed by Brutality
  assert.equal(canSupport(support('added-fire'),skill('fireball')),true); // spell hit is supported, not attack-only
  assert.equal(canSupport(support('melee-physical'),skill('fireball')),false);
  assert.equal(canSupport(support('echo'),skill('cyclone')),false);
});

test('all level 1-20 more/increased rows stay in their typed channels',()=>{
  const common=[25,25,26,27,28,28,29,30,31,31,32,33,34,34,35,36,37,37,38,39];
  const melee=[30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49];
  const elemental=[20,20,21,22,23,23,24,25,26,26,27,28,29,29,30,31,32,32,33,34];
  const bleed=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19]; // 3.19 Chance to Bleed rows
  const fast=[40,40,41,42,43,43,44,45,46,46,47,48,49,49,50,51,52,52,53,54];
  const multiSpeed=[35,35,36,36,37,37,38,38,39,39,40,40,41,41,42,42,43,43,44,44];
  const multiDamage=[-30,-29,-29,-28,-28,-27,-27,-26,-26,-25,-25,-24,-24,-23,-23,-22,-22,-21,-21,-20];
  const culling=[0,2,4,6,8,10,12,14,16,18,20,22,24,26,28,30,32,34,36,38];
  byLevel('fireball','controlled',(b,n)=>assert.equal(b.more.spell,1+common[n-1]/100));
  byLevel('cleave','brutality',(b,n)=>assert.equal(b.more.physical,1+common[n-1]/100));
  byLevel('fireball','elemental-focus',(b,n)=>assert.equal(b.more.elemental,1+elemental[n-1]/100));
  byLevel('poison','swift-affliction',(b,n)=>{assert.equal(b.dotMore,1+common[n-1]/100);assert.equal(b.duration,.75);});
  byLevel('cleave','melee-physical',(b,n)=>{assert.equal(b.more.physical,1+melee[n-1]/100);assert.equal(b.speed,.9);assert.equal(b.more.melee,1);});
  byLevel('cleave','bleed-support',(b,n)=>assert.equal(b.bleedMore,1+bleed[n-1]/100));
  byLevel('fireball','echo',(b,n)=>{assert.equal(b.speed,1+fast[n-1]/100);assert.deepEqual(b.repeatMultipliers,[1,1]);});
  byLevel('cleave','multistrike',(b,n)=>{const hit=1+multiDamage[n-1]/100;assert.equal(b.speed,1+multiSpeed[n-1]/100);assert.deepEqual(b.repeatMultipliers,[hit,hit*1.22,hit*1.44]);assert.equal(b.more.melee,1);});
  byLevel('fireball','culling',(b,n)=>assert.equal(b.increased.all,culling[n-1]/100));
});

test('point-damage gem level rows use the exact CalcTools effectiveness curve',()=>{
  const coldLevels=[8,10,13,17,21,25,29,33,37,40,43,46,49,52,55,58,61,64,67,70];
  const poisonLevels=[1,2,4,7,11,16,20,24,28,32,36,40,44,48,52,56,60,64,67,70];
  const poisonMin=[.8,.8,1.2,1,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8,.8];
  const poisonMax=[1.5,2.2,2,1.8,1.8,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2,1.2];
  const expected=(actor,base,inc,min,max)=>{const steps=actor-1,e=(3.885209+.360246*steps)*base*(1+inc)**steps;return {min:Math.round(e*min),max:Math.round(e*max)};};
  const cold=state('fireball',['added-cold']),light=state('fireball',['added-lightning']),poison=state('poison',['poison-support']);
  for(let n=1;n<=20;n++){
    setGemInstanceProgress(cold,'added-cold',{level:n,xp:0});setGemInstanceProgress(light,'added-lightning',{level:n,xp:0});setGemInstanceProgress(poison,'poison-support',{level:n,xp:0});
    assert.deepEqual(supportBonuses(cold).addedCold,expected(coldLevels[n-1],.58050000667572,.035900000482798,.8,1.2));
    assert.deepEqual(supportBonuses(light).addedLightning,expected(coldLevels[n-1],.52710002660751,.037200000137091,.1,1.9));
    assert.deepEqual(supportBonuses(poison).addedChaos,expected(poisonLevels[n-1],.2732999920845,.03999999910593,poisonMin[n-1],poisonMax[n-1]));
  }
});

test('ailment, duration, culling and fortify channels use independent fields',()=>{
  const s=state('poison',['poison-support','swift-affliction','bleed-support','culling']);
  const b=supportBonuses(s);
  assert.equal(b.poisonChance,.4);assert.equal(b.poisonRate,1);assert.equal(b.bleedChance,.25);
  assert.equal(b.dotMore,1+39/100);assert.equal(b.duration,.75);assert.equal(b.culling,.1);
  assert.equal(b.cullRecovery,0);
  const fortify=state('cleave',['fortify']);setGemInstanceProgress(fortify,'fortify',{quality:20});
  const f=supportBonuses(fortify);assert.equal(f.fortify,1);assert.equal(f.fortifyDuration,1); // 3.19 Fortify quality is attack damage, not duration
  assert.equal(f.increased.attack,.1);
  // Fortify's ailment bonus arrives through the inherited melee hit base; the
  // ailmentMore channel is reserved for ailment-only gems so it is never doubled.
  assert.equal(f.more.melee,1.19);assert.equal(f.ailmentMore,1);
  assert.equal(supportBonuses(state('cleave',['deadly-ailments'])).ailmentMore,1.44,'ailment-only gems own this channel');
});

test('physical support quality adds its increased damage exactly once in real stats',()=>{
  for(const ids of [['melee-physical'],['brutality'],['melee-physical','brutality']]){
    const s=state('cleave',ids),before=getStats(s);
    for(const id of ids)setGemInstanceProgress(s,id,{quality:20});
    const after=getStats(s),increased=ids.length*.1;
    const expected=before.damageParts.physical*(1+increased/(1+before.damagePct));
    assert.ok(Math.abs(after.damageParts.physical-expected)<.003,`${ids}: expected ${expected}, got ${after.damageParts.physical}`);
  }
});

test('physical modifiers inherit into extra fire without scaling unrelated flat fire',()=>{
  const s=state('cleave',['melee-physical','added-fire']);
  const ring=generateItem(s,100,'normal','ring1');
  ring.rarity='magic';
  s.equipment.ring1=ring;
  const clean=getStats(s),physicalMore=supportBonuses(s).more.physical;
  const fire=makePobMod(ring,'AddedFireDamage7',()=>.99999);
  assert.deepEqual(fire.values,[18,31]);
  ring.prefixes.push(fire);
  const flat=getStats(s),global=1+flat.damagePct;
  const cleave=equippedGemGroups(s).flatMap(group=>group.active)
    .find(member=>member.definition?.id==='cleave'&&member.instance);
  assert.ok(cleave,'Cleave must use an equipped active gem instance');
  assert.ok(Math.abs(flat.damageParts.fire-clean.damageParts.fire-24.5*gemAddedDamageEffectiveness('cleave',cleave.instance.level)*global)<.003,'Cleave uses its PoB gem-level added damage effectiveness for flat fire');
  setGemInstanceProgress(s,'melee-physical',{quality:20});
  const quality=getStats(s),rawPhysical=clean.damageParts.physical/(global*physicalMore);
  assert.ok(Math.abs(quality.damageParts.fire-flat.damageParts.fire-rawPhysical*.39*.1*physicalMore)<.003,'physical quality inherits only into physical-as-extra fire');
});

test('real bleed and poison rates apply shared hit and ailment MORE only once',()=>{
  function probe(skillId,ids,seed){
    const s=state(skillId,ids),definition=skill(skillId);
    const active=equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance);
    assert.ok(active,`${definition.id} must use an equipped active gem instance`);
    gemRuntimeFor(s,active.instance.id).actionTimer=10_000;
    s.running=true;s.seed=seed;
    s.enemy={name:'倍率测试靶',hp:1e8,maxHp:1e8,damage:0,interval:1e6,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,startedAt:s.elapsed};
    advanceGame(s,.25);return s.enemy.ailments;
  }
  for(const scenario of [
    {skill:'cleave',ids:['bleed-support'],extra:'melee-physical',kind:'bleed',more:1.49},
    {skill:'viper',ids:[],extra:'fortify',kind:'poison',more:1.19},
  ]){
    let compared=0;
    for(let seed=1;seed<=40;seed++){
      const plain=probe(scenario.skill,scenario.ids,seed).find(a=>a.kind===scenario.kind);
      const boosted=probe(scenario.skill,[...scenario.ids,scenario.extra],seed).find(a=>a.kind===scenario.kind);
      if(!plain||!boosted)continue;
      const ratio=boosted.rate/plain.rate;
      assert.ok(Math.abs(ratio-scenario.more)<.0001,`${scenario.kind}/${scenario.extra}: expected ${scenario.more}, got ${ratio}`);
      compared++;
    }
    assert.ok(compared>0,`${scenario.kind} must be exercised by an actual hit`);
  }
});
