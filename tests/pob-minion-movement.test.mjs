import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {affixesHaveGroupConflict,groupsUsedByAffixes} from '../src/items/affix-groups.mjs';
import {makePobMod,pobModsForItem,pobModStats,pobModText,pobSpecialModsForItem,validatePobMod} from '../src/items/pob-mods.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const low=()=>0;
const high=()=>.999999;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,`${actual} ≠ ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));
const persisted=state=>JSON.parse(serializeGame(state));

function gear(state,english){
  const base=ITEM_BASES.find(base=>base.english===english);
  assert.ok(base,english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(state,100,'normal',slot,base.weaponType);
  applyBase(item,base,low);
  item.rarity='rare';
  state.equipment[slot]=item;
  return item;
}

function socketActiveGem(state,skillId,level=20){
  const weapon=state.equipment.weapon;
  weapon.sockets=socketLayoutWithMainLink(['白']);
  const instance=createGemInstance(state,skillId,{level});
  const result=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,result.message);
  const runtime=gemRuntimeFor(state,instance.id);
  runtime.actionTimer=100;
  runtime.cooldownRemaining=0;
  return instance;
}

function replaceActiveGem(state,skillId){
  const removed=perform(state,'gem-unsocket',{slot:'weapon',index:0});
  assert.ok(removed.ok,removed.message);
  return socketActiveGem(state,skillId);
}

function configuredMinion(modId,convocation=false){
  const state=createGame('witch',884);
  state.level=100;
  
  equipGemAttributes(state);
  const wand=gear(state,'Calling Wand');
  if(convocation)wand.suffixes.push(makePobMod(wand,'MinionGrantsConvocation1',low));
  const ring=gear(state,'Bone Ring');
  ring.suffixes.push(makePobMod(ring,'Intelligence9',high));
  if(modId)ring.suffixes.push(makePobMod(ring,modId,high));
  const source=socketActiveGem(state,'summon',1);
  assert.equal(state.allies.mode,'minion');
  assert.equal(state.allies.sourceSkillId,'summon');
  assert.equal(state.equipment.weapon.sockets.gemIds[0],source.id);
  return state;
}

function encounter(modId){
  const state=configuredMinion(modId);
  state.autoFlask=false;
  state.running=true;
  state.stunTimer=.35;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:0});
  advanceGame(state,.25);
  assert.equal(state.allies.mode,'minion');
  assert.equal(state.allies.units.length,2);
  return state;
}

function minionEncounter(modId,convocation=false){
  const state=configuredMinion(modId,convocation);
  state.autoFlask=false;
  state.running=true;
  state.stunTimer=.35;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,interval:10,damage:0});
  advanceGame(state,3.75);
  assert.equal(state.allies.mode,'minion');
  assert.ok(state.allies.units.length>=2);
  state.allies.units=state.allies.units.slice(0,2);
  state.stunTimer=60;
  return state;
}

test('五档自然召唤物移速保留骨戒标签、源权重、阶级与区间',()=>{
  const state=createGame('witch',881);
  const ring=gear(state,'Bone Ring');
  const pool=pobModsForItem(ring,'suffixes').filter(mod=>mod.group==='MinionMovementSpeed');
  assert.deepEqual(pool.map(mod=>[mod.id,mod.level,mod.tier,mod.weight]),[
    ['MinionMovementSpeed1',1,5,2000],
    ['MinionMovementSpeed2',15,4,2000],
    ['MinionMovementSpeed3',30,3,2000],
    ['MinionMovementSpeed4',40,2,2000],
    ['MinionMovementSpeed5',55,1,2000],
  ]);
  pool.forEach((definition,index)=>{
    const min=6+index*5,max=min+4;
    assert.equal(definition.mapped,true);
    assert.deepEqual(definition.ranges,[{min,max,step:1}]);
    const affix=makePobMod(ring,definition.id,low);
    assert.deepEqual(pobModStats(affix),{local:{},global:{minionMovementSpeed:min/100}});
    assert.doesNotMatch(pobModText(affix),/未结算/);
    assert.ok(validatePobMod(ring,'suffixes',affix));
    assert.equal(makePobMod({...ring,level:definition.level-1},definition.id,low),null);
    assert.equal(makePobMod(gear(state,'Iron Ring'),definition.id,low),null);
  });
  assert.ok(!pobModsForItem(ring,undefined,new Set(['MinionMovementSpeed'])).some(mod=>mod.group==='MinionMovementSpeed'));
});

test('精华与工艺的召唤物移速保持独立源组，真实工艺可与自然移速共存',()=>{
  const state=createGame('witch',882);
  state.level=100;
  
  const ring=gear(state,'Bone Ring');
  ring.suffixes.push(makePobMod(ring,'MinionMovementSpeed5',high));
  const used=groupsUsedByAffixes(ring.suffixes);
  for(const [source,id,level,tier,min,max] of [
    ['bench','bench:253',30,2,13,17],
    ['bench','bench:254',60,1,18,22],
    ['essence','essence:7:2:MinionRunSpeedEssence2',10,6,13,15],
    ['essence','essence:7:3:MinionRunSpeedEssence3',26,5,16,18],
    ['essence','essence:7:4:MinionRunSpeedEssence4',42,4,19,21],
    ['essence','essence:7:5:MinionRunSpeedEssence5',58,3,22,24],
    ['essence','essence:7:6:MinionRunSpeedEssence6',74,2,25,27],
    ['essence','essence:7:7:MinionRunSpeedEssence7',82,1,28,30],
  ]){
    const definition=pobSpecialModsForItem(ring,source,undefined,used).find(mod=>mod.id===id);
    assert.ok(definition?.mapped,id);
    assert.deepEqual([definition.group,definition.level,definition.tier],['MinionRunSpeed',level,tier]);
    assert.deepEqual(definition.ranges,[{min,max,step:1}]);
    const affix=makePobMod(ring,id,low);
    assert.deepEqual(pobModStats(affix),{local:{},global:{minionMovementSpeed:min/100}});
    assert.ok(validatePobMod(ring,'suffixes',affix));
    assert.equal(makePobMod({...ring,level:level-1},id,low),null);
  }
  for(const id of Object.keys(state.currency))state.currency[id]=100;
  const crafted=perform(state,'bench',{id:ring.id,mod:'bench:254'});
  assert.ok(crafted.ok,crafted.message);
  assert.deepEqual(ring.suffixes.map(mod=>mod.group),['MinionMovementSpeed','MinionRunSpeed']);
  assert.equal(affixesHaveGroupConflict(ring.suffixes),false);
  const sum=ring.suffixes.reduce((total,mod)=>total+mod.value,0);
  near(getStats(state).minionMovementSpeed,sum);
  near(getStats(reload(state)).minionMovementSpeed,sum);
  assert.ok(!pobSpecialModsForItem(ring,'essence',undefined,groupsUsedByAffixes(ring.suffixes)).some(mod=>mod.group==='MinionRunSpeed'));
});

test('当前全部普通池词缀均有运行时映射',()=>{
  const reachable=new Map();
  for(const base of ITEM_BASES){
    for(const definition of pobModsForItem({baseId:base.id,level:100})){
      reachable.set(definition.id,definition);
      assert.equal(definition.mapped,true,`${base.english} ${definition.id}`);
    }
  }
  assert.equal(reachable.size,1155);
});

test('普通骷髅来源自动部署 RaisedSkeleton，并按移动速度结算接敌帧',()=>{
  const state=encounter('MinionMovementSpeed1');
  const [first,second]=state.allies.units;
  assert.deepEqual(state.allies.units.map(unit=>[unit.actor,unit.actorLevel,unit.travel,unit.timer,unit.interval]),[
    ['RaisedSkeleton',10,.5,0,0.8],['RaisedSkeleton',10,.5,0,0.8],
  ]);
  near(getStats(state).minionMovementSpeed,.1);
  const movementSpeed=1+getStats(state).minionMovementSpeed;
  for(const unit of [first,second])unit.targetAt=state.enemy.startedAt;
  advanceGame(state,.25);
  for(const unit of [first,second]){
    near(unit.travel,.5-.25*movementSpeed);
    near(unit.timer,0);
  }
  advanceGame(state,.25);
  for(const unit of [first,second]){
    near(unit.travel,0);
    near(unit.timer,.5-.5/movementSpeed);
  }
  assert.equal(state.allies.hits,0);
  assert.equal(first.interval,0.8);
  assert.equal(second.interval,0.8);
});

test('自然移速缩短当前召唤来源的接敌时钟，不依赖旧队伍形态',()=>{
  const boosted=encounter('MinionMovementSpeed5');
  const control=encounter();
  near(getStats(boosted).minionMovementSpeed,.3);
  near(getStats(control).minionMovementSpeed,0);
  for(const state of [boosted,control]){
    assert.equal(state.allies.mode,'minion');
    assert.ok(state.allies.units.every(unit=>unit.actor==='RaisedSkeleton'));
    for(const unit of state.allies.units){unit.travel=.15;unit.timer=0;unit.targetAt=state.enemy.startedAt;}
    state.stunTimer=60;
    advanceGame(state,.25);
  }
  near(boosted.allies.units[0].timer,.25-.15/1.3);
  near(control.allies.units[0].timer,.25-.15);
  assert.ok(boosted.allies.units[0].timer>control.allies.units[0].timer);
});

test('途中换装后按当前移动速度走完剩余路程',()=>{
  const state=encounter('MinionMovementSpeed1');
  advanceGame(state,.25);
  const [first,second]=state.allies.units;
  const remaining=first.travel;
  const secondRemaining=second.travel;
  assert.equal(secondRemaining,remaining);
  const progress=first.timer;
  const previous=state.equipment.ring1;
  const replacement=gear(state,'Bone Ring');
  replacement.suffixes.push(makePobMod(replacement,'MinionMovementSpeed5',high));
  state.equipment.ring1=previous;
  state.inventory.push(replacement);
  const equipped=perform(state,'equip',{id:replacement.id,slot:'ring1'});
  assert.ok(equipped.ok,equipped.message);
  near(first.travel,remaining);
  near(getStats(state).minionMovementSpeed,.3);
  advanceGame(state,.25);
  const walking=remaining/1.3;
  near(first.travel,0);
  near(first.timer,progress+.25-walking);
  near(second.travel,0);
  near(second.timer,progress+.25-walking);
});

test('新敌人按当前 RaisedSkeleton 来源重置接敌与行动时钟',()=>{
  const state=encounter();
  const [front,second]=state.allies.units;
  front.hp*=.8;
  const hp=front.hp;
  const previous=state.allies.targetAt;
  for(const unit of [front,second]){
    unit.targetAt=state.enemy.startedAt;
    unit.travel=0;
    unit.timer=0;
  }
  front.timer=front.interval-.25;
  state.enemy.hp=.01;
  state.stunTimer=60;
  advanceGame(state,.25);
  assert.equal(state.enemy,null);
  assert.equal(state.allies.hits,1);
  advanceGame(state,.25);
  assert.ok(state.enemy);
  assert.ok(state.allies.targetAt>previous);
  assert.equal(state.allies.targetAt,state.enemy.startedAt);
  near(front.hp,hp);
  assert.equal(front.actor,'RaisedSkeleton');
  assert.equal(second.actor,'RaisedSkeleton');
  near(front.travel,.25);
  near(front.timer,0);
  near(second.travel,.25);
  near(second.timer,0);
});

test('接敌途中读档与离线挂机逐帧获得相同战斗状态',()=>{
  const online=encounter('MinionMovementSpeed1');
  advanceGame(online,.25);
  const offline=reload(online);
  assert.deepEqual(persisted(offline).allies,persisted(online).allies);
  for(let tick=0;tick<40;tick++)advanceGame(online,.25);
  claimOffline(offline,10);
  for(const key of ['allies','enemy','seed','playerHp','mana','attackTimer','enemyTimer']){
    assert.deepEqual(persisted(offline)[key],persisted(online)[key],key);
  }
});

test('手动召回保留当前 RaisedSkeleton 的位置并重置行动计时',()=>{
  const manual=minionEncounter('MinionMovementSpeed5');
  advanceGame(manual,1.5);
  const [front,caster]=manual.allies.units;
  front.travel=.15;caster.travel=.15;
  front.targetAt=manual.enemy.startedAt;caster.targetAt=manual.enemy.startedAt;
  front.hp*=.5;
  assert.ok(perform(manual,'ally',{id:'recall'}).ok);
  assert.equal(front.hp,front.maxHp);
  assert.deepEqual(manual.allies.units.slice(0,2).map(unit=>[unit.actor,unit.travel,unit.timer]),[
    ['RaisedSkeleton',.15,0],['RaisedSkeleton',.15,0],
  ]);
  advanceGame(manual,.25);
  near(front.travel,0);
  near(front.timer,.25-.15/1.3);
  near(caster.travel,0);
  near(caster.timer,.25-.15/1.3);
});

test('装备号召在当前召唤来源下自动触发并重新接敌',()=>{
  const automatic=minionEncounter('MinionMovementSpeed1',true);
  advanceGame(automatic,1.25);
  const unit=automatic.allies.units[0];
  unit.travel=.15;
  unit.targetAt=automatic.enemy.startedAt;
  const progress=unit.timer;
  unit.hp*=.5;
  automatic.mana=getStats(automatic).manaCap;
  const mana=automatic.mana;
  advanceGame(automatic,.25);
  assert.equal(automatic.allies.convocationAt,automatic.elapsed);
  assert.equal(automatic.mana,mana-6);
  near(unit.travel,0);
  near(unit.timer,progress+.25);
  automatic.stunTimer=0;
  const restored=reload(automatic);
  advanceGame(automatic,.25);
  advanceGame(restored,.25);
  assert.deepEqual(persisted(restored).allies,persisted(automatic).allies);
});

test('当前 RaisedSkeleton 使用召唤物移速与自身 PoB 施法间隔',()=>{
  const state=minionEncounter('MinionMovementSpeed5');
  const stats=getStats(state);
  const [first,second]=state.allies.units;
  assert.equal(state.allies.mode,'minion');
  assert.ok(state.allies.units.every(unit=>unit.actor==='RaisedSkeleton'));
  near(stats.minionMovementSpeed,.3);
  for(const unit of [first,second]){unit.travel=.15;unit.timer=0;unit.targetAt=state.enemy.startedAt;}
  tickAllies(state,stats,()=>{});
  for(const unit of [first,second]){
    near(unit.travel,0);
    near(unit.timer,.25-.15/1.3);
    near(unit.interval,0.8);
  }
});

test('没有移速词缀时当前召唤 actor 仍按基础接敌时钟行动',()=>{
  const state=minionEncounter();
  const [unit]=state.allies.units;
  assert.equal(state.allies.mode,'minion');
  assert.equal(unit.actor,'RaisedSkeleton');
  unit.travel=.15;unit.timer=0;unit.targetAt=state.enemy.startedAt;
  tickAllies(state,getStats(state),()=>{});
  near(unit.travel,0);
  near(unit.timer,.1);
  near(unit.interval,0.8);
});

test('移动速度归零时当前召唤 actor 保留路程与出手余量，恢复后接续',()=>{
  const state=minionEncounter();
  const [front,caster]=state.allies.units;
  const hitsBefore=state.allies.hits;
  front.travel=.125;
  front.timer=.5;
  caster.travel=0;
  caster.timer=caster.interval;
  const frozen={...getStats(state),minionMovementSpeed:-1};
  tickAllies(state,frozen,()=>{});
  near(front.travel,.125);
  near(front.timer,.5);
  near(caster.timer,0);
  assert.equal(state.allies.hits,hitsBefore+1);
  tickAllies(state,{...frozen,minionMovementSpeed:.3},()=>{});
  near(front.travel,0);
  near(front.timer,.5+.25-.125/1.3);
  near(caster.timer,.25);
  assert.equal(state.allies.hits,hitsBefore+1);
});

test('图腾运行自身放置和代施时钟，召唤物移速作用于侍从阵型',()=>{
  const boosted=minionEncounter('MinionMovementSpeed5');
  const control=minionEncounter();
  for(const state of [boosted,control]){
    replaceActiveGem(state,'fireball');
    grantMechanicTalent(state,'ancestralBond');
    advanceGame(state,5.5);
    assert.equal(state.allies.mode,'totem');
    assert.ok(state.allies.hits>0);
    assert.ok(state.allies.units.every(unit=>unit.kind==='totem'));
    assert.equal(state.allies.units[0].travel,0);
    assert.equal(state.allies.targetAt,null);
  }
  assert.deepEqual(boosted.allies,control.allies);
  assert.deepEqual(boosted.enemy,control.enemy);
});

test('读档严格校验接敌剩余路程与目标时间戳',()=>{
  const state=encounter('MinionMovementSpeed1');
  assert.doesNotThrow(()=>reload(state));
  for(const value of [-.1,.51,Infinity,NaN,null,'0.25',undefined]){
    const invalid=structuredClone(state);
    invalid.allies.units[0].travel=value;
    assert.throws(()=>reload(invalid),/随从/,String(value));
  }
  for(const value of [undefined,null,-1,state.elapsed+1,'0.25']){
    const invalid=structuredClone(state);
    invalid.allies.targetAt=value;
    assert.throws(()=>reload(invalid),/随从/,String(value));
  }
  const second=structuredClone(state);
  second.allies.units[1].travel=.51;
  assert.throws(()=>reload(second),/随从/);
  const totem=structuredClone(state);
  replaceActiveGem(totem,'fireball');
  grantMechanicTalent(totem,'ancestralBond');
  advanceGame(totem,4);
  totem.allies.units[0].travel=.01;
  assert.throws(()=>reload(totem),/随从/);
});
