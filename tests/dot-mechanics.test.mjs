import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform,runDummy} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {nativeSkillDamage,supportBonuses} from '../src/core/systems.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {activeHitStats,encounterOptions,resolveActiveUse} from '../src/skills/pob-active-combat.mjs';
import {skillFor} from '../src/skills/skill-data.mjs';

function placeGem(s,slot,index,definitionId,level=20,quality=0){
  const instance=createGemInstance(s,definitionId,{level,quality});
  const result=perform(s,'gem-socket',{slot,index,id:instance.id});
  assert.ok(result.ok,result.message);
  return instance;
}

function equipGemGroup(s,skillId,supports=[],levels={}){
  const slot=supports.length>2?'body':'weapon';
  if(slot==='body'&&!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
  if(slot==='body'&&s.equipment.weapon?.sockets?.gemIds?.[0]){
    const result=perform(s,'gem-unsocket',{slot:'weapon',index:0});
    assert.ok(result.ok,result.message);
  }
  const socketCount=slot==='body'?6:Math.max(2,supports.length+1);
  const item=s.equipment[slot];
  item.sockets=createSocketLayout(
    Array(socketCount).fill('白'),
    [Array.from({length:socketCount},(_,index)=>index)],
  );
  placeGem(s,slot,0,skillId,levels[skillId]??20);
  for(const [offset,id] of supports.entries())placeGem(s,slot,offset+1,id,levels[id]??20);
}

function equippedInstance(s,definitionId){
  return equippedGemGroups(s).flatMap(group=>group.members)
    .find(member=>member.definition?.id===definitionId)?.instance;
}

function setGemQuality(s,definitionId,quality){
  const instance=equippedInstance(s,definitionId);
  assert.ok(instance,definitionId+' should be socketed');
  instance.quality=quality;
}

function state(skillId='soul-drain',supports=[],levels={}){
  const s=createGame('witch',8841);s.level=100;
  const weaponType=skillId==='poison'?'bow':skillId==='viper'?'dagger':skillId==='cleave'?'axe':'wand';
  const weapon=generateItem(s,1,'normal','weapon',weaponType);
  const base=ITEM_BASES.filter(item=>item.slot==='weapon'&&item.weaponType===weaponType)
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0];
  applyBase(weapon,base,()=>0);s.equipment.weapon=weapon;
  equipGemAttributes(s);
  equipGemGroup(s,skillId,supports,levels);
  return s;
}

function primeActiveCast(s,interval=getStats(s).interval){
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  gemRuntimeFor(s,active.instance.id).actionTimer=interval;
}

// The panel ailment rate is built from the custom skill's flat base, while a
// real hit settles through the PoB segment packets; compare ailments with
// the segment rate and the packet roll range instead of the panel number.
function segmentAilment(s,kind){
  const stats=getStats(s),support=supportBonuses(s,stats),skill=skillFor(s);
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  s.activeGemInstanceId=active.instance.id;gemRuntimeFor(s,active.instance.id);
  s.enemy??={name:'段靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  const action=resolveActiveUse(skill.id,encounterOptions(s,stats,skill,support,1e6,()=>.5));
  assert.equal(action.segments.length,1,skill.id+' segment count');
  const hit=activeHitStats(stats,support,skill,action.segments[0]);
  const rollMin=hit.stats.lightningRollMin??.9;
  return {rate:hit.stats.ailmentRates[kind],rollMin,rollMax:2-rollMin,stats,support};
}
const inRollRange=(roll,segment)=>roll>=segment.rollMin-.01&&roll<=segment.rollMax+.01;

function hitOnce(s,{seed=1,moving=false}={}){
  s.running=true;s.seed=seed;
  primeActiveCast(s);
  s.enemy={name:'DoT 测试靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,moving};
  advanceGame(s,.25);
  return s.enemy.ailments;
}

test('Deadly Ailments reserves its 80% less modifier for hits',()=>{
  const plain=state('fireball'),supported=state('fireball',['deadly-ailments']);
  const support=supportBonuses(supported);
  assert.equal(support.hitMore,.2);
  assert.equal(support.ailmentMore,1.44);
  hitOnce(plain);hitOnce(supported);
  assert.ok(Math.abs(supported.enemy.directDamage/plain.enemy.directDamage-.2)<.001);
});

test('Soulrend native chaos DoT is separate from added hit damage and ailment supports',()=>{
  const plain=state(),added=state('soul-drain',['added-chaos']);
  const deadly=state('soul-drain',['deadly-ailments']);
  const unbound=state('soul-drain',['unbound-ailments']);
  const swift=state('soul-drain',['swift-affliction']);
  const quality=state();setGemQuality(quality,'soul-drain',20);
  assert.ok(getStats(added).damage>getStats(plain).damage,'Added Chaos must still improve the hit');
  assert.equal(getStats(added).nativeDotRate,getStats(plain).nativeDotRate);
  assert.equal(getStats(quality).nativeDotRate,getStats(plain).nativeDotRate,'Soulrend quality changes duration, not DoT damage');
  assert.equal(getStats(deadly).nativeDotRate,getStats(plain).nativeDotRate,'ailment MORE does not scale Soulrend\'s native DoT');
  assert.equal(getStats(unbound).nativeDotRate,getStats(plain).nativeDotRate,'ailment duration does not scale Soulrend\'s native DoT');
  assert.ok(Math.abs(getStats(swift).nativeDotRate/getStats(plain).nativeDotRate-1.39)<1e-9);
  assert.ok(Math.abs(getStats(plain).nativeDotDuration-.6)<1e-9);
  assert.ok(Math.abs(getStats(quality).nativeDotDuration-.8)<1e-9);
  assert.ok(Math.abs(getStats(swift).nativeDotDuration-.45)<1e-9);
  const linked=['void-manip','deadly-ailments','unbound-ailments','swift-affliction','less-duration'];
  const levels={'soul-drain':11,'void-manip':9,'deadly-ailments':9,'unbound-ailments':11,'swift-affliction':8,'less-duration':1};
  const build=state('soul-drain',linked,levels);build.level=60;equipGemAttributes(build,6);
  const wand=generateItem(build,1,'normal','weapon','wand');
  applyBase(wand,ITEM_BASES.filter(item=>item.slot==='weapon'&&item.weaponType==='wand')
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0],()=>0);
  build.equipment.weapon=wand;
  equipGemGroup(build,'soul-drain',linked,levels);
  const report=runDummy(build,{seconds:30,boss:false,full:false});
  assert.ok(report.dot>report.direct,`screenshot 5-link should be DoT-led: ${JSON.stringify({direct:report.direct,dot:report.dot})}`);
  assert.ok(report.dot/report.total>.8,`screenshot 5-link DoT share: ${report.dot/report.total}`);
});

test('native bases follow gem and actor level; Soulrend and Caustic Arrow use their explicit DoT tags',()=>{
  const soulrend=state('soul-drain',[],{'soul-drain':11});
  const levelOne=state('soul-drain',[],{'soul-drain':1});
  assert.equal(nativeSkillDamage(soulrend).dot,1102.1833333333334);
  assert.equal(nativeSkillDamage(levelOne).dot,179.41666666666666);
  const actorScaled=structuredClone(soulrend);actorScaled.actorLevel=60;
  assert.ok(nativeSkillDamage(actorScaled).dot>nativeSkillDamage(soulrend).dot);
  assert.equal(nativeSkillDamage(structuredClone(soulrend)).dot,nativeSkillDamage(soulrend).dot);
  const spell=state('soul-drain',['controlled'],{'soul-drain':11}),projectile=state('soul-drain',['projectiles'],{'soul-drain':11});
  assert.ok(getStats(spell).nativeDotRate>getStats(soulrend).nativeDotRate,'Soulrend native DoT accepts spell damage');
  assert.equal(getStats(projectile).nativeDotRate,getStats(soulrend).nativeDotRate,'Soulrend native DoT excludes projectile-only damage');
  const caustic=state('poison'),causticProjectile=state('poison',['projectiles']);
  assert.ok(getStats(causticProjectile).nativeDotRate>getStats(caustic).nativeDotRate,'Caustic Ground accepts projectile damage');
});

test('Poison uses physical and chaos hit damage at 30% per second; Viper Strike poison lasts its 4s skill duration',()=>{
  const s=state('viper',['poison-support']),segment=segmentAilment(s,'poison'),stats=segment.stats;
  const ailments=hitOnce(s);
  const poison=ailments.find(a=>a.kind==='poison');
  assert.ok(poison,'Viper Strike plus Poison Support has a guaranteed combined poison chance');
  const critScale=s.lastHit.crit?(stats.perfectAgony?stats.critMulti:1.5):1;
  const observedRoll=poison.rate/(segment.rate*critScale);
  assert.ok(inRollRange(observedRoll,segment),`source hit roll scales poison: ${observedRoll}`);
  assert.equal(poison.remaining,4,'poison duration is the Viper Strike skill duration');
});

test('Bleed and Ignite use their own source type, base rate, duration and moving-target rule',()=>{
  let bleed,bleedSeed;
  for(let seed=1;seed<=80&&!bleed;seed++){
    const s=state('cleave',['bleed-support']);
    const ailments=hitOnce(s,{seed});
    bleed=ailments.find(a=>a.kind==='bleed');
    if(bleed)bleedSeed=seed;
  }
  assert.ok(bleed,'Bleed Support should proc within deterministic samples');
  assert.equal(bleed.remaining,5);
  const stationary=state('cleave',['bleed-support']);
  const still=hitOnce(stationary,{seed:bleedSeed}).find(a=>a.kind==='bleed');
  const moving=state('cleave',['bleed-support']);
  const running=hitOnce(moving,{seed:bleedSeed,moving:true}).find(a=>a.kind==='bleed');
  assert.ok(still&&running);
  assert.equal(running.rate,still.rate,'movement does not snapshot into the bleed instance');
  advanceGame(stationary,.25);advanceGame(moving,.25);
  assert.ok(Math.abs(moving.enemy.dotDamage/stationary.enemy.dotDamage-3)<1e-9,'movement triples bleed damage while it is ticking');

  let ignite;
  for(let sample=1;sample<=80&&!ignite;sample++){
    const s=state('fireball');
    const ailments=hitOnce(s,{seed:sample*7919});
    if(!s.lastHit?.crit)ignite=ailments.find(a=>a.kind==='ignite');
  }
  assert.ok(ignite,'Fireball can ignite on a non-critical hit using its source ignite chance');
  assert.equal(ignite.remaining,4);
});

test('Vile Toxins scales poison separately and grants per-stack hit MORE without capping poison',()=>{
  const s=state('viper',['vile-toxins']),support=supportBonuses(s);
  assert.equal(support.poisonMore,1.19);
  assert.equal(support.poisonHitMorePerStack,.05);
  assert.equal(support.poisonHitStackLimit,8);
  const hit=poisons=>{
    const target=state('cleave',['vile-toxins']);target.running=true;target.seed=771;primeActiveCast(target);
    target.enemy={name:'叠层测试靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:Array.from({length:poisons},()=>({kind:'poison',rate:1,remaining:2})),chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
    advanceGame(target,.25);return target.lastHit.amount;
  };
  // Hit amounts are rounded to integers, so allow one point of rounding.
  const baseHit=hit(0);
  assert.ok(Math.abs(hit(1)-baseHit*1.05)<=1);
  assert.ok(Math.abs(hit(12)-baseHit*1.4)<=1);
  const uncapped=state('viper',['poison-support','vile-toxins']);uncapped.running=true;uncapped.seed=17;primeActiveCast(uncapped);
  uncapped.enemy={name:'无限中毒靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:Array.from({length:12},()=>({kind:'poison',rate:1,remaining:2})),chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  advanceGame(uncapped,.25);
  assert.equal(uncapped.enemy.ailments.filter(a=>a.kind==='poison').length,13,'Vile Toxins must not cap poison instances');
});

test('ailment modifiers stay in scope and duration-only supports do not extend poison',()=>{
  const plain=state('viper',['poison-support']),deadly=state('viper',['poison-support','deadly-ailments']);
  assert.ok(Math.abs(getStats(deadly).ailmentRates.poison/getStats(plain).ailmentRates.poison-1.44)<1e-9);
  // Panel DPS settles through enemy armour at the real hit size, so
  // the 80% less hit also mitigates slightly harder than 0.2x.
  assert.ok(Math.abs(getStats(deadly).dps/getStats(plain).dps
    -.2*getStats(deadly).enemyMitigationFactor
      /getStats(plain).enemyMitigationFactor)<1e-5);
  const moreDuration=state('viper',['poison-support','more-duration']);
  const swift=state('viper',['poison-support','swift-affliction']);
  const basePoison=hitOnce(plain).find(a=>a.kind==='poison'),longer=hitOnce(moreDuration).find(a=>a.kind==='poison'),shorter=hitOnce(swift).find(a=>a.kind==='poison');
  assert.equal(basePoison.remaining,4);
  assert.equal(longer.remaining,4,'More Duration modifies skill effects, not ailment duration');
  assert.equal(shorter.remaining,3,'Swift Affliction explicitly shortens damaging ailments');
  assert.ok(Math.abs(shorter.rate/basePoison.rate-1.39)<1e-9);
});

test('critical ailments receive the PoE 1.5 multiplier, independent of ordinary critical multiplier',()=>{
  const segment=segmentAilment(state('fireball',['crit-damage']),'ignite');
  let critical=false,ordinary=false;
  for(let sample=1;sample<=1000&&(!critical||!ordinary);sample++){
    const seed=sample*7919;
    const s=state('fireball',['crit-damage']),stats=getStats(s),ignite=hitOnce(s,{seed}).find(a=>a.kind==='ignite');
    if(!ignite)continue;
    const ratio=ignite.rate/segment.rate;
    if(s.lastHit.crit){critical=true;assert.ok(inRollRange(ratio/1.5,segment),`critical ailment ratio ${ratio}`);assert.ok(stats.critMulti>1.5);}
    else{ordinary=true;assert.ok(inRollRange(ratio,segment),`ordinary ailment ratio ${ratio}`);}
  }
  assert.ok(critical&&ordinary,'deterministic samples include critical and ordinary ignites');
});

test('Full Life ailment More is snapshotted before the hit can heal the player',()=>{
  const s=state('viper',['poison-support','leech','guard']),segment=segmentAilment(s,'poison'),stats=segment.stats;
  const full=state('viper',['poison-support','leech','guard']);
  full.playerHp=getStats(full).maxHp;
  const fullPoison=hitOnce(full).find(a=>a.kind==='poison');
  s.playerHp=stats.maxHp-20;
  const poison=hitOnce(s).find(a=>a.kind==='poison');
  assert.ok(poison&&fullPoison);
  assert.equal(s.playerHp,stats.maxHp,'Life Gain on Hit heals the player to full after the hit resolves');
  assert.equal(full.lastHit.crit,s.lastHit.crit,'same seed, same crit outcome');
  const fullLifeMore=segment.support.fullLifeMore;
  assert.ok(fullLifeMore>1);
  assert.ok(Math.abs(fullPoison.rate/poison.rate-fullLifeMore)<1e-9,
    'the just-landed hit does not gain Full Life damage retroactively');
});

test('Multistrike repeat More values scale the ailments from each repeat',()=>{
  const s=state('cleave',['bleed-support','multistrike'],{multistrike:1});
  const segment=segmentAilment(s,'bleed');
  const stats=segment.stats,support=supportBonuses(s),repeatSum=support.repeatMultipliers.reduce((sum,value)=>sum+value,0);
  s.running=true;s.enemy={name:'多重打击靶',hp:1e9,maxHp:1e9,damage:0,interval:1e6,isBoss:false,actions:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  const samples=2000;
  let total=0;
  for(let sample=1;sample<=samples;sample++){
    s.seed=sample*7919;s.mana=stats.manaCap;s.enemy.ailments=[];primeActiveCast(s,stats.interval);advanceGame(s,.25);
    total+=s.enemy.ailments.filter(a=>a.kind==='bleed').reduce((sum,a)=>sum+a.rate,0);
  }
  const observed=total/(samples*segment.rate);
  // Bleed Support chance per repeat hit, hit chance, repeat More sum, and
  // the 1.5 ailment crit multiplier (not the ordinary crit multiplier).
  const expected=.25*stats.hitChance*repeatSum*(1+stats.effectiveCritChance*.5);
  assert.ok(Math.abs(observed/expected-1)<.1,`repeat-scaled ailment ratio ${observed}, expected ${expected}`);
});

test('only the strongest active ignite deals damage and a weaker one resumes after fractional expiry',()=>{
  const s=state('soul-drain');s.running=true;s.attackTimer=0;
  s.enemy={name:'叠层靶',hp:1e9,maxHp:1e9,damage:0,interval:10,isBoss:false,actions:0,ailments:[
    {kind:'ignite',rate:10,remaining:.125},{kind:'ignite',rate:5,remaining:.5},
  ],chill:0,chillTime:0,shock:0,shockTime:0,stun:0};
  advanceGame(s,.25);
  assert.equal(s.enemy.dotDamage,1.875,'the strongest rate applies for 0.125s, then the weaker rate resumes');
  assert.equal(s.enemy.ailments.length,1);
  assert.equal(s.enemy.ailments[0].remaining,.25);
});

test('Caustic Arrow ground has its own chaos DoT and survives Elemental Focus',()=>{
  const plain=state('poison'),added=state('poison',['added-chaos']),focus=state('poison',['elemental-focus']);
  assert.ok(Math.abs(getStats(plain).nativeDotRate-getStats(added).nativeDotRate)<1e-9);
  assert.equal(getStats(focus).nativeDotRate,getStats(plain).nativeDotRate);
  const ailments=hitOnce(focus).filter(a=>a.kind==='caustic');
  assert.equal(ailments.length,1);
  assert.equal(ailments[0].remaining,2);
});
