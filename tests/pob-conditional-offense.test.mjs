import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {makePobMod,pobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} ≠ ${expected}`);
const baseByName=name=>ITEM_BASES.find(base=>base.english===name);

function build({classId='warrior',skillId='heavy',seed=410}={}){
  const s=createGame(classId,seed);
  s.level=100;
  equipGemAttributes(s);
  const selected=perform(s,'skill',{skillId});
  assert.ok(selected.ok,selected.message);
  s.running=true;
  s.enemy={name:'条件伤害测试目标',hp:1e8,maxHp:1e8,damage:0,interval:10,isBoss:false,
    actions:0,swings:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,frozen:0,stun:0,
    blindUntil:0,blindEvasionReduction:0,startedAt:0,directDamage:0,dotDamage:0,cullDamage:0};
  s.deployments.targetAt=s.enemy.startedAt;
  return s;
}

function equipMod(s,{baseName,slot,influence,id}){
  const base=baseByName(baseName);
  assert.ok(base,baseName);
  const previous=s.equipment[slot];
  const item=applyBase(generateItem(s,100,'rare',slot,base.weaponType),base);
  if(slot==='weapon'&&previous?.sockets)item.sockets=structuredClone(previous.sockets);
  const side=pobMod(id)?.side;
  assert.ok(side,`${id} has no affix side`);
  item.prefixes=[];item.suffixes=[];item.influences=[influence];
  if(slot==='ring1'&&side==='prefixes'){
    item.suffixes=['Strength9','Dexterity9','Intelligence9'].map(attributeId=>{
      const attribute=makePobMod(item,attributeId,()=>.999999);
      assert.ok(attribute,`${attributeId} unavailable on ${baseName}`);
      return attribute;
    });
  }
  const mod=makePobMod(item,id,()=>.999999);
  assert.ok(mod,`${id} unavailable on ${baseName}`);
  item[side].push(mod);
  s.equipment[slot]=item;
  return mod;
}

function activeMember(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'an active gem instance is required');
  return active;
}

function activeAilment(enemy,kind){
  enemy.ailments=[{kind,rate:100,remaining:3}];
}

test('chilled-enemy increased hit damage applies only while chill is active and does not scale ailment damage',()=>{
  const s=build({classId:'witch',skillId:'fireball'});
  const mod=equipMod(s,{baseName:'Rustic Sash',slot:'belt',influence:'redeemer',id:'DamageChilledEnemiesInfluence3'});
  const unconditioned=getStats(s);
  s.enemy.chillTime=2;
  const chilled=getStats(s);
  const unconditionedHit=Object.values(unconditioned.damageParts).reduce((sum,value)=>sum+value,0);
  const chilledHit=Object.values(chilled.damageParts).reduce((sum,value)=>sum+value,0);
  near(chilled.globalIncrease,unconditioned.globalIncrease+mod.value);
  near(chilledHit/unconditionedHit,chilled.globalIncrease/unconditioned.globalIncrease);
  near(chilled.ailmentRates.ignite,unconditioned.ailmentRates.ignite);
  s.enemy.chillTime=0;s.enemy.frozen=2;
  near(Object.values(getStats(s).damageParts).reduce((sum,value)=>sum+value,0),unconditionedHit);
});

test('conditional fire, cold, and lightning additions enter hit packets only for their target states',()=>{
  const burningOnly=build({classId:'witch',skillId:'fireball'});
  const burningMod=equipMod(burningOnly,{baseName:'Rustic Sash',slot:'belt',influence:'warlord',id:'FireDamageBurningEnemiesInfluence3'});
  const plainBurning=getStats(burningOnly);
  burningOnly.enemy.ailments=[{kind:'burn',stacks:1,strength:.1,remaining:3}];
  const activeBurning=getStats(burningOnly);
  assert.ok(activeBurning.damageParts.fire>plainBurning.damageParts.fire);
  near(activeBurning.fireMinAgainstBurningEnemies,burningMod.values[0]);
  burningOnly.enemy.ailments=[{kind:'ignite',rate:100,remaining:3}];
  assert.ok(getStats(burningOnly).damageParts.fire>plainBurning.damageParts.fire,'ignite also satisfies PoB Burning');

  const ignited=build({classId:'witch',skillId:'fireball'});
  const fire=equipMod(ignited,{baseName:'Iron Ring',slot:'ring1',influence:'elder',id:'ChanceToIgniteAddedDamageUber1'});
  const plainFire=getStats(ignited);
  activeAilment(ignited.enemy,'ignite');
  const ignitedFire=getStats(ignited);
  assert.ok(ignitedFire.damageParts.fire>plainFire.damageParts.fire);
  assert.ok(ignitedFire.ailmentRates.ignite>plainFire.ailmentRates.ignite);
  near(ignitedFire.fireMinAgainstIgnitedEnemies,fire.values[0]);

  const chilled=build({classId:'witch',skillId:'fireball'});
  equipMod(chilled,{baseName:'Iron Ring',slot:'ring1',influence:'shaper',id:'ChanceToFreezeAddedDamageUber1'});
  const plainCold=getStats(chilled).damageParts.cold;
  chilled.enemy.chillTime=2;
  const chilledCold=getStats(chilled).damageParts.cold;
  assert.ok(chilledCold>plainCold);
  chilled.enemy.chillTime=0;chilled.enemy.frozen=2;
  assert.ok(getStats(chilled).damageParts.cold>plainCold,'freeze alone satisfies the alternative condition');
  chilled.enemy.frozen=0;
  near(getStats(chilled).damageParts.cold,plainCold);

  const shocked=build({classId:'witch',skillId:'fireball'});
  equipMod(shocked,{baseName:'Iron Ring',slot:'ring1',influence:'shaper',id:'ChanceToShockAddedDamageUber1'});
  const plainLightning=getStats(shocked).damageParts.lightning;
  shocked.enemy.shockTime=2;
  assert.ok(getStats(shocked).damageParts.lightning>plainLightning);
  shocked.enemy.shockTime=0;
  near(getStats(shocked).damageParts.lightning,plainLightning);
});

test('conditional critical chance is added with no invented cap (100% natural max) for shock, poison, and blind',()=>{
  const cases=[
    {classId:'warrior',skillId:'heavy',baseName:'Rustic Sash',slot:'belt',influence:'crusader',id:'CriticalStrikeChanceShockedEnemiesInfluence3__',condition:enemy=>{enemy.shockTime=2;}},
    {classId:'shadow',skillId:'viper',baseName:'Glass Shank',slot:'weapon',influence:'elder',id:'CriticalStrikeChanceAgainstPoisonedEnemiesUber1',condition:enemy=>activeAilment(enemy,'poison')},
    {classId:'shadow',skillId:'viper',baseName:'Nailed Fist',slot:'weapon',influence:'shaper',id:'CriticalChanceAgainstBlindedEnemiesUber1_',condition:enemy=>{enemy.blindUntil=4;}},
  ];
  for(const config of cases){
    const s=build(config);
    const mod=equipMod(s,config);
    const beforeStats=getStats(s);
    const baseCritChance=beforeStats.critChance/(1+beforeStats.critChancePct);
    config.condition(s.enemy);
    const after=getStats(s).critChance;
    near(after,Math.min(1,baseCritChance*(1+beforeStats.critChancePct+mod.value)));
    s.enemy.shockTime=0;s.enemy.blindUntil=0;s.enemy.ailments=[];
    near(getStats(s).critChance,beforeStats.critChance);
  }
});

test('damage and ailment increases against blinded enemies refresh after the hit that applies blind',()=>{
  const plain=build({classId:'warrior',skillId:'heavy',seed:997});
  const conditional=build({classId:'warrior',skillId:'heavy',seed:997});
  const gloveBase=baseByName('Rawhide Gloves');
  const gloves=applyBase(generateItem(conditional,100,'rare','gloves'),gloveBase);
  gloves.prefixes=[];gloves.suffixes=[];gloves.influences=['redeemer'];
  gloves.suffixes.push(makePobMod(gloves,'GlobalChanceToBlindOnHitInfluenceMaven',()=>.999999));
  conditional.equipment.gloves=gloves;
  const weaponMod=equipMod(conditional,{baseName:'Rusted Hatchet',slot:'weapon',influence:'elder',id:'BlindOnHitUber3'});
  equipMod(plain,{baseName:'Rusted Hatchet',slot:'weapon',influence:'elder',id:'BlindOnHitUber3'});
  plain.equipment.weapon.suffixes=plain.equipment.weapon.suffixes.filter(affix=>affix.id!=='BlindOnHitUber3');
  assert.ok(weaponMod.value>0);
  const modlessStats=getStats(plain),conditionalStats=getStats(conditional);
  near(Object.values(conditionalStats.damageParts).reduce((sum,value)=>sum+value,0),
    Object.values(modlessStats.damageParts).reduce((sum,value)=>sum+value,0));

  let blinded,attackSeed;
  for(let seed=1;seed<=5000;seed++){
    const s=structuredClone(conditional);s.seed=seed;
    gemRuntimeFor(s,activeMember(s).instance.id).actionTimer=getStats(s).interval;
    advanceGame(s,.25);
    if(s.lastHit&&s.enemy.blindUntil>s.elapsed){blinded=s;attackSeed=seed;break;}
  }
  assert.ok(blinded,'a deterministic attack should apply the equipped blind chance');
  const sameSeed=structuredClone(plain);sameSeed.seed=attackSeed;
  gemRuntimeFor(sameSeed,activeMember(sameSeed).instance.id).actionTimer=getStats(sameSeed).interval;
  advanceGame(sameSeed,.25);
  assert.ok(sameSeed.lastHit);
  assert.equal(blinded.lastHit.mitigated,sameSeed.lastHit.mitigated,'the hit that blinds does not gain blind-conditional damage');
  assert.equal(blinded.lastHit.crit,sameSeed.lastHit.crit,'the hit that blinds does not gain blind-conditional critical chance');

  const nowBlind=getStats(blinded),stillPlain=getStats(sameSeed);
  const hitBlind=Object.values(nowBlind.damageParts).reduce((sum,value)=>sum+value,0);
  const hitPlain=Object.values(stillPlain.damageParts).reduce((sum,value)=>sum+value,0);
  near(nowBlind.globalIncrease,stillPlain.globalIncrease+.3);
  assert.ok(nowBlind.damagePct>stillPlain.damagePct);
  assert.ok(hitBlind>hitPlain);
  assert.ok(nowBlind.ailmentRates.bleed>stillPlain.ailmentRates.bleed);
  const restored=deserializeGame(serializeGame(blinded));
  near(Object.values(getStats(restored).damageParts).reduce((sum,value)=>sum+value,0),hitBlind);
});
