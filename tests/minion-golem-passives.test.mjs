import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {minionConfigFor, woundAlly} from '../src/combat/allies.mjs';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const STEP=.25;
const byPobId=new Map(TREE_NODES.map(node=>[node.pobId,node]));

function near(actual,expected,message=''){
  const difference=Math.abs(actual-expected);
  assert.ok(difference<1e-8,message+' expected '+expected+', got '+actual);
}

function character(skillId,seed=9137){
  const state=createGame('witch',seed);
  state.level=100;
  equipGemAttributes(state);
  createGemInstance(state,skillId,{level:20});
  const skill=SKILLS.find(candidate=>candidate.id===skillId);
  assert.ok(skill,'missing skill '+skillId);
  if(!skill.weapons.includes(state.equipment.weapon?.weaponType)){
    const weapon=generateItem(state,1,'normal','weapon',skill.weapons[0]);
    state.inventory.push(weapon);
    const result=perform(state,'equip',{id:weapon.id,slot:'weapon'});
    assert.ok(result.ok,result.message);
  }
  const result=perform(state,'skill',{skillId});
  assert.ok(result.ok,result.message);
  assert.equal(getStats(state).gemLayout.mainActive,true,skillId+' should be active');
  return state;
}

function allocatePath(state,pobId){
  const node=byPobId.get(pobId);
  assert.ok(node,'missing PoB node '+pobId);
  const result=perform(state,'allocate-path',{nodeId:node.id});
  assert.ok(result.ok,result.message);
}

function allocateDirect(state,pobId){
  const node=byPobId.get(pobId);
  assert.ok(node,'missing PoB node '+pobId);
  state.allocated.push(node.id);
}

function startEncounter(state){
  state.running=true;
  state.autoFlask=false;
  advanceGame(state,STEP);
  assert.ok(state.enemy,'combat should start');
  state.enemy.damage=0;
  state.enemy.interval=10;
}

function advanceUntil(state,predicate,message,seconds=50){
  const deadline=state.elapsed+seconds;
  while(!predicate(state)&&state.elapsed<deadline)advanceGame(state,STEP);
  assert.ok(predicate(state),message);
}

function liveUnit(state,predicate=unit=>unit.kind==='golem'){
  return state.allies.units.find(unit=>unit.hp>0&&predicate(unit));
}

function withoutMinions(state){
  const copy=structuredClone(state);
  copy.allies.units=[];
  return copy;
}

function golemBuffsFor(state){
  const config=minionConfigFor(state);
  assert.ok(config);
  const sourceGem=Object.values(state.gemInstances).find(instance=>instance.definitionId===state.skillId);
  assert.ok(sourceGem,'missing equipped source gem '+state.skillId);
  return minionFamilyRulesFor(config.sourceId,{level:config.level,
    quality:sourceGem.quality||0}).special.golemBuffs;
}

test('存活魔像的实际增益按多个天赋效果相加缩放，无魔像时不提供增益',()=>{
  const state=character('summon-flame-golem');
  const buffs=golemBuffsFor(state);
  assert.ok(buffs.damagePct>0&&buffs.areaOfEffectPct>0);
  const nodeIds=[15167,24872,34506];
  for(const id of nodeIds)allocatePath(state,id);

  const emptyStats=getStats(state);
  assert.deepEqual(emptyStats.golemBuffSourceIds,[]);
  startEncounter(state);
  advanceUntil(state,current=>liveUnit(current),'the flame golem should be summoned');
  const golem=liveUnit(state);
  const firstId=golem.id;
  const expectedEffect=nodeIds.reduce((sum,id)=>sum+(byPobId.get(id).stats.golemBuffEffectPct||0),0);
  const noGolem=getStats(withoutMinions(state));
  const active=getStats(state);
  near(active.damagePct-noGolem.damagePct,buffs.damagePct/100*(1+expectedEffect),'scaled flame golem damage buff');
  near(active.areaPct-noGolem.areaPct,buffs.areaOfEffectPct/100*(1+expectedEffect),'scaled flame golem area buff');

  golem.hp=0;
  const deadStats=getStats(state);
  assert.deepEqual(deadStats.golemBuffSourceIds,[]);
  near(deadStats.damagePct-getStats(withoutMinions(state)).damagePct,0,'a dead golem grants no buff');
  advanceGame(state,STEP);
  advanceUntil(state,current=>liveUnit(current)&&liveUnit(current).id!==firstId,
    'the dead golem should be resummoned');
  const replacement=getStats(state);
  assert.ok(replacement.golemBuffSourceIds.length>0);
  const replacementControl=getStats(withoutMinions(state));
  near(replacement.damagePct-replacementControl.damagePct,
    buffs.damagePct/100*(1+expectedEffect),'replacement golem restores the scaled buff');
});

test('魔像生命加成只改变魔像，不改变普通召唤物生命',()=>{
  const baselineGolem=character('summon-flame-golem',9201);
  const improvedGolem=character('summon-flame-golem',9201);
  allocateDirect(improvedGolem,24872);
  startEncounter(baselineGolem);startEncounter(improvedGolem);
  advanceUntil(baselineGolem,current=>liveUnit(current),'baseline golem should be summoned');
  advanceUntil(improvedGolem,current=>liveUnit(current),'improved golem should be summoned');
  const baseLife=liveUnit(baselineGolem).maxHp;
  const improvedLife=liveUnit(improvedGolem).maxHp;
  assert.ok(improvedLife>baseLife);
  assert.ok(Math.abs(improvedLife/baseLife-1.15)<.01,
    'expected the 15% golem life increase, got '+baseLife+' -> '+improvedLife);

  const baselineMinion=character('summon-zombie',9202);
  const improvedMinion=character('summon-zombie',9202);
  allocateDirect(improvedMinion,24872);
  startEncounter(baselineMinion);startEncounter(improvedMinion);
  advanceUntil(baselineMinion,current=>liveUnit(current,unit=>unit.kind!=='golem'),'baseline minion should be summoned');
  advanceUntil(improvedMinion,current=>liveUnit(current,unit=>unit.kind!=='golem'),'improved minion should be summoned');
  assert.equal(liveUnit(improvedMinion,unit=>unit.kind!=='golem').maxHp,
    liveUnit(baselineMinion,unit=>unit.kind!=='golem').maxHp);
});

test('Grave Intentions按最终召唤物生命增加最大能盾，并先吸收受伤',()=>{
  const state=character('summon-zombie',9301);
  allocateDirect(state,49047);
  allocateDirect(state,61982);
  startEncounter(state);
  advanceUntil(state,current=>liveUnit(current,unit=>unit.kind!=='golem'),'the zombie should be summoned');
  const unit=liveUnit(state,unit=>unit.kind!=='golem');
  const stats=getStats(state);
  near(stats.minionLifeAsExtraES,.2);
  const expectedMaxES=unit.energyShieldFromOwnerLifePct*stats.fullLife+unit.energyShieldFlat+
    unit.maxHp*stats.minionLifeAsExtraES;
  near(unit.maxEnergyShield,expectedMaxES,'extra ES uses final minion max life');
  near(unit.energyShield,unit.maxEnergyShield,'new minions start at full ES');

  state.zoneId=0;
  stats.minionBlock=0;stats.minionSpellBlock=0;stats.minionPhysicalReduction=0;
  stats.minionResistance=0;stats.minionMaxResistance=0;stats.minionMaxChaosResistance=0;
  stats.minionShield=null;stats.allyAura=null;
  unit.armor=0;unit.physicalReduction=0;
  unit.resistances={fire:0,cold:0,lightning:0,chaos:0};
  const firstHit=Math.min(10,unit.energyShield/2);
  assert.ok(firstHit>0);
  const hpBefore=unit.hp,shieldBefore=unit.energyShield;
  woundAlly(state,stats,firstHit,unit);
  near(unit.hp,hpBefore,'ES absorbs the first part without life loss');
  near(unit.energyShield,shieldBefore-firstHit,'ES is spent before life');

  const spill=7;
  const currentShield=unit.energyShield,hpBeforeSpill=unit.hp;
  woundAlly(state,stats,currentShield+spill,unit);
  near(unit.energyShield,0,'the second hit exhausts ES first');
  near(unit.hp,hpBeforeSpill-spill,'only damage beyond ES reaches life');
});

test('魔像与额外能盾状态可读档，并在离线续算中保持在线结果',()=>{
  const state=character('summon-flame-golem',9401);
  for(const id of [15167,24872,34506,61982])allocatePath(state,id);
  startEncounter(state);
  advanceUntil(state,current=>liveUnit(current),'the golem should be summoned');
  const unit=liveUnit(state);
  assert.ok(unit.maxEnergyShield>0);
  unit.energyShield=Math.max(0,unit.energyShield-5);

  const saved=serializeGame(state);
  const loaded=deserializeGame(saved);
  const restoredUnit=liveUnit(loaded);
  assert.equal(restoredUnit.energyShield,unit.energyShield);
  assert.equal(restoredUnit.maxEnergyShield,unit.maxEnergyShield);
  assert.deepEqual(getStats(loaded).golemBuffSourceIds,
    loaded.allies.units.filter(candidate=>candidate.kind==='golem'&&candidate.hp>0).map(candidate=>candidate.id));

  const online=deserializeGame(saved);
  const offline=deserializeGame(saved);
  advanceGame(online,20);
  claimOffline(offline,20);
  assert.deepEqual(offline.allies,online.allies);
  assert.deepEqual(offline.enemy,online.enemy);
  assert.equal(offline.elapsed,online.elapsed);
  assert.equal(offline.seed,online.seed);
});
