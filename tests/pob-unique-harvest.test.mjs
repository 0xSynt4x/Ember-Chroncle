import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {applyPobUnique, pobUniqueLines} from '../src/items/pob-uniques.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {createLeechState} from '../src/combat/leech.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, String(actual) + ' ≠ ' + String(expected));
const harvest = POB_UNIQUES.find(item => item.english === 'The Harvest');

function installActiveSkill(state, skillId) {
  for (const group of equippedGemGroups(state)) {
    for (const active of group.active) {
      if (!active.instance) continue;
      const removed = perform(state, 'gem-unsocket', {slot:group.equipmentSlot, index:active.socketIndex});
      assert.ok(removed.ok, removed.message);
    }
  }
  const body = generateItem(state, 100, 'normal', 'body');
  body.sockets = createSocketLayout(['白'], [[0]]);
  state.equipment.body = body;
  const instance = createGemInstance(state, skillId);
  const placed = perform(state, 'gem-socket', {slot:'body', index:0, id:instance.id});
  assert.ok(placed.ok, placed.message);
  return instance;
}

function setActionTimer(state, value) {
  const active = equippedGemGroups(state).flatMap(group => group.active).find(member => member.instance);
  assert.ok(active, 'expected an equipped active gem instance');
  gemRuntimeFor(state, active.instance.id).actionTimer = value;
}

function build(skillId='cleave', classId='duelist') {
  const s=createGame(classId,731);
  s.level=100;
  s.autoFlask=false;
  equipGemAttributes(s);
  const item=generateItem(s,100,'unique','weapon','axe',harvest.id);
  s.equipment.weapon=applyPobUnique(item,harvest.id,()=>1);
  installActiveSkill(s,skillId);
  s.flaskCharges=5;
  return s;
}

function firstHit(base, seed) {
  const s=structuredClone(base);
  s.running=true;
  setActionTimer(s,0);
  advanceGame(s,.25);
  s.lastHit=undefined;
  const stats=getStats(s);
  s.playerHp=stats.maxHp/2;
  Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10,evasion:0,actions:0,ailments:[]});
  s.enemyTimer=10;
  setActionTimer(s,stats.interval);
  s.seed=seed;
  const start=s.elapsed;
  for(let frame=0;frame<80;frame++){
    advanceGame(s,.25);
    if(s.lastHit?.at>start)return s;
  }
  return null;
}

function hitWithCrit(base, isCrit) {
  for(let seed=1;seed<=1024;seed++){
    const s=firstHit(base,seed);
    if(s&&s.lastHit.crit===isCrit)return s;
  }
  assert.fail('unable to find a ' + (isCrit?'critical':'non-critical') + ' direct hit');
}

function missWithHarvest(base) {
  base.zoneId = 11;
  base.highestZone = 11;
  for(let seed=1;seed<=1024;seed++){
    const s=structuredClone(base);
    s.running=true;
    setActionTimer(s,0);
    advanceGame(s,.25);
    s.lastHit=undefined;
    const stats=getStats(s);
    s.playerHp=stats.maxHp/2;
    Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:1e6,actions:0,ailments:[]});
    s.enemyTimer=0;
    setActionTimer(s,getStats(s).interval);
    s.seed=seed*987654321;
    const action=s.actionCount;
    for(let frame=0;frame<8&&s.actionCount===action;frame++)advanceGame(s,.25);
    if(s.actionCount>action&&!s.lastHit)return s;
  }
  assert.fail('unable to find a missed direct attack');
}

test('The Harvest PoB lines map to critical life leech and flask charge stats',()=>{
  assert.ok(harvest);
  const life=harvest.lines.find(line=>line.text==='1.2% of Damage Leeched as Life on Critical Strike');
  const flask=harvest.lines.find(line=>line.text==='Gain a Flask Charge when you deal a Critical Strike');
  assert.equal(life.mapped,true);
  assert.deepEqual(life.keys,['lifeLeechOnCrit']);
  assert.equal(life.scale,.01);
  assert.equal(flask.mapped,true);
  assert.deepEqual(flask.keys,['flaskChargeOnCrit']);
  assert.equal(flask.flag,true);
  const displayed=pobUniqueLines(build().equipment.weapon).map(line=>line.text);
  assert.ok(displayed.some(text=>text.includes('暴击时伤害生命偷取')));
  assert.ok(displayed.includes('暴击时获得药剂充能'));

  const replica=POB_UNIQUES.find(item=>item.english==='Replica Harvest');
  const replicaLife=replica.lines.find(line=>line.text===life.text);
  assert.equal(replicaLife.mapped,true);
  assert.equal(replica.lines.some(line=>line.keys?.includes('flaskChargeOnCrit')),false);
});

test('a player attack critical strike leeches 1.2% of actual hit damage; a non-critical hit does not proc',()=>{
  const base=build();
  const stats=getStats(base);
  near(stats.lifeLeechOnCrit,.012);
  assert.equal(stats.flaskChargeOnCrit,1);

  const critical=hitWithCrit(base,true);
  assert.ok(critical.lastHit.amount>0);
  assert.equal(critical.flaskCharges,6);
  assert.equal(critical.leech.life.length,1);
  near(critical.leech.life[0].remaining,critical.lastHit.amount*.012);
  near(critical.leech.life[0].rate,critical.lastHit.amount*.012/3);
  assert.equal(critical.leech.life[0].time,3);

  const ordinary=hitWithCrit(base,false);
  assert.equal(ordinary.lastHit.amount>0,true);
  assert.equal(ordinary.flaskCharges,5);
  assert.deepEqual(ordinary.leech.life,[]);
});

test('a player spell critical strike also triggers The Harvest',()=>{
  const base=build('fireball','witch');
  const critical=hitWithCrit(base,true);
  assert.equal(critical.lastHit.crit,true);
  assert.ok(critical.lastHit.amount>0);
  assert.equal(critical.flaskCharges,6);
  near(critical.leech.life[0].remaining,critical.lastHit.amount*.012);
});

test('an attack that deals no damage does not trigger either critical effect',()=>{
  const missed=missWithHarvest(build());
  assert.equal(missed.enemy.hp,1e9);
  assert.equal(missed.flaskCharges,5);
  assert.deepEqual(missed.leech.life,[]);
});

test('critical life leech obeys the shared total recovery rate cap',()=>{
  const s=build();
  const stats={...getStats(s),lifeLeechCap:4};
  s.playerHp=stats.maxHp/2;
  s.leech=createLeechState();
  drainHit(s,stats,1e6,0,undefined,true);
  drainHit(s,stats,1e6,0,undefined,true);
  assert.equal(s.leech.life.length,1);
  near(s.leech.life[0].rate,4);
  near(s.leech.life[0].remaining,12);
  assert.equal(s.leech.life[0].time,3);
});

test('critical flask charges stop at 30',()=>{
  const base=build();
  base.flaskCharges=29;
  assert.equal(hitWithCrit(base,true).flaskCharges,30);
  base.flaskCharges=30;
  assert.equal(hitWithCrit(base,true).flaskCharges,30);
});

test('unequipping The Harvest removes both critical effects',()=>{
  const s=build();
  const item=s.equipment.weapon;
  assert.ok(perform(s,'unequip',{id:item.id}).ok);
  const fallback=generateItem(s,100,'normal','weapon','axe');
  s.equipment.weapon=fallback;
  s.flaskCharges=5;
  const stats=getStats(s);
  assert.equal(stats.lifeLeechOnCrit,0);
  assert.equal(stats.flaskChargeOnCrit,0);
  const critical=hitWithCrit(s,true);
  assert.equal(critical.flaskCharges,5);
  assert.deepEqual(critical.leech.life,[]);
});

test('save reload and offline continuation preserve critical leech and flask procs',()=>{
  const state=hitWithCrit(build(),true);
  const loaded=deserializeGame(serializeGame(state));
  assert.equal(getStats(loaded).lifeLeechOnCrit,.012);
  assert.equal(loaded.flaskCharges,state.flaskCharges);
  assert.deepEqual(loaded.leech,state.leech);

  const offline=structuredClone(loaded),online=structuredClone(loaded);
  const summary=claimOffline(offline,12);
  for(let frame=0;frame<48;frame++)advanceGame(online,.25);
  assert.equal(summary.seconds,12);
  assert.deepEqual(offline,online);
  assert.ok(offline.flaskCharges>loaded.flaskCharges);
  assert.ok(offline.lifeLog.lifeLeech>loaded.lifeLog.lifeLeech);
});

test('damage over time ticks do not trigger the critical effects',()=>{
  const s=build();
  s.running=true;
  setActionTimer(s,0);
  advanceGame(s,.25);
  const stats=getStats(s);
  s.enemy.ailments=[{kind:'ignite',damageType:'fire',rate:100,remaining:1}];
  s.enemy.hp=1e9;
  s.enemy.maxHp=1e9;
  s.enemyTimer=10;
  setActionTimer(s,0);
  const hp=s.enemy.hp;
  advanceGame(s,.25);
  assert.ok(s.enemy.hp<hp);
  assert.equal(s.flaskCharges,5);
  assert.deepEqual(s.leech.life,[]);
  assert.equal(stats.lifeLeechOnCrit,.012);
});

test('a guaranteed minion critical strike does not trigger The Harvest',()=>{
  const s=build('summon','witch');
  installActiveSkill(s,'summon');
  assert.equal(s.allies.mode,'minion');
  s.running=true;
  setActionTimer(s,0);
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  advanceGame(s,3.75);
  assert.ok(s.allies.units.length>0);
  for(const unit of s.allies.units)unit.actorRules={...unit.actorRules,guaranteedCrit:true};
  const hits=s.allies.hits,damage=s.allies.damage;
  advanceGame(s,1.25);
  assert.ok(s.allies.hits>hits);
  assert.ok(s.allies.damage>damage);
  assert.equal(s.flaskCharges,5);
  assert.deepEqual(s.leech.life,[]);
});
