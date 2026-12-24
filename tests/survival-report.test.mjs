import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES, ZONES} from '../src/core/data.mjs';
import {advanceGame, claimOffline, createGame, deserializeGame, getStats, perform, serializeGame, survivalReport} from '../src/core/engine.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

function start(effect) {
  const s=createGame('witch',507);
  if(effect)grantMechanicTalent(s,effect);
  s.autoFlask=false;
  return s;
}
function near(actual,expected,tolerance=1e-8) {
  assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} ≠ ${expected}`);
}
function roundTrip(s) {
  const loaded=deserializeGame(serializeGame(s));
  assert.deepEqual(survivalReport(loaded),survivalReport(s));
  return loaded;
}

test('report uses full pools, separates avoidance from lethal hits, and does not advance combat',()=>{
  const s=start(),r=getStats(s),before=structuredClone(s),report=survivalReport(s);
  assert.deepEqual(s,before);
  assert.equal(report.death,null);
  for(const key of ['lifeLeech','manaLeech','flasks','coverage','seconds'])assert.equal(report[key],0,key);
  for(const key of ['evasion','block','spellBlock','regen'])assert.equal(report[key],r[key],key);
  const pool=r.maxHp+r.barrierMax;
  near(report.limits.physical,pool/(1-r.reduction),1);
  for(const type of ['fire','cold','lightning','chaos'])near(report.limits[type],pool/(1-r[type+'Resistance']),1);
  const attack=.65*(1-r.reduction)*(1-r.block),spell=.35*(1-r.fireResistance)*(1-r.spellBlock);
  near(report.ehp,pool/((1-r.evasion)*(attack+spell)),1);
  s.playerHp=1;s.mana=0;s.barrier=0;
  assert.deepEqual(survivalReport(s),report);
});

test('mana protection, EB buffer, void and recovery talents report their actual defensive pools',()=>{
  for(const [mode,effect] of [['mind','mindOverMatter'],['ward','borrowLight'],['void','void'],['blood','bloodContract'],['siphon','siphon']]){
    const s=start(effect),r=getStats(s);
    s.mana=0;s.barrier=0;
    const {limits,ehp}=survivalReport(s);
    const manaPool=r.manaCap+(r.eldritchBattery?r.barrierMax:0);
    const extra=r.manaBeforeLife?Math.min(manaPool,r.maxHp*r.manaBeforeLife/(1-r.manaBeforeLife)):0;
    const shield=r.eldritchBattery?0:r.barrierMax;
    near(limits.physical,(r.maxHp+shield+extra)/(1-r.reduction),1);
    assert.ok(Number.isFinite(ehp)&&ehp>0,mode);
    if(mode==='void')assert.equal(limits.chaos,Infinity);
    else assert.ok(Number.isFinite(limits.chaos),mode);
  }
});

test('fatal boss swing retains its source, damage and mana split after recovery and reload',()=>{
  const s=start('mindOverMatter');s.running=true;s.playerHp=12;s.mana=12;
  advanceGame(s,.25);
  const enemy=s.enemy.name,area=ZONES[s.zoneId].name;
  Object.assign(s.enemy,{damage:500,swings:2,isBoss:true});s.enemyTimer=s.enemy.interval;
  advanceGame(s,.25);
  assert.equal(s.deaths,1);assert.equal(s.enemy,null);
  const death=structuredClone(survivalReport(s).death);
  assert.equal(death.enemy,enemy);assert.ok(death.area.includes(area));
  assert.equal(death.at,s.elapsed);assert.equal(death.heavy,true);
  assert.ok(death.diverted>0&&death.hp>0);
  for(const key of ['raw','mitigated','absorbed','diverted'])near(death[key],s.lastWound[key]);
  near(death.hp,12+survivalReport(s).regen*.5);
  assert.ok(death.hp+death.absorbed+death.diverted<death.mitigated);
  const corrupt=structuredClone(s);corrupt.lifeLog.death.heavy='yes';
  assert.throws(()=>deserializeGame(serializeGame(corrupt)),/生存/);
  const loaded=roundTrip(s);advanceGame(loaded,8.25);
  assert.ok(loaded.playerHp>0);assert.deepEqual(survivalReport(loaded).death,death);
});

test('siphon counts only credited recovery, not pending leech, regeneration or overflow',()=>{
  const s=start('siphon'),r=getStats(s);s.running=true;s.playerHp=12;s.mana=12;
  advanceGame(s,.25);
  // Automatic casts are driven by the gem instance timer, not attackTimer.
  const main=equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(main,'an equipped active gem is required');
  gemRuntimeFor(s,main.instance.id).actionTimer=r.interval;
  advanceGame(s,.25);
  assert.ok(s.leech.life.length&&s.leech.mana.length);
  const instant=survivalReport(s);
  assert.ok(instant.lifeLeech>0,'Vaal Pact immediately credits life recovery from the hit');
  assert.equal(instant.manaLeech,0);
  const hp=s.playerHp,mana=s.mana;advanceGame(s,.25);
  const first=survivalReport(s);
  assert.ok(first.lifeLeech>0&&first.manaLeech>0);
  near(first.lifeLeech-instant.lifeLeech,s.playerHp-hp-r.regen*.25);
  near(first.manaLeech,s.mana-mana-r.manaRegen*.25);
  s.playerHp=r.maxHp;s.mana=r.manaCap;advanceGame(s,.25);
  near(survivalReport(s).lifeLeech,first.lifeLeech);near(survivalReport(s).manaLeech,first.manaLeech);
  roundTrip(s);
});

test('only successful drinks count; three seconds of ongoing healing cover half of six seconds',()=>{
  for(const sustained of [false,true]){
    const s=start();
    if(sustained)s.allocated.push(TREE_NODES.find(n=>n.effect==='flaskBlood').id);
    s.playerHp=10;
    assert.ok(perform(s,'flask').ok);assert.equal(perform(s,'flask').ok,false);
    advanceGame(s,5);assert.equal(survivalReport(s).seconds,0);
    s.running=true;advanceGame(s,6);
    const report=survivalReport(s);
    assert.equal(report.seconds,6);assert.equal(report.flasks,1);
    near(report.coverage,sustained?.5:0);
  }
});

test('live and offline steps accumulate the same report across a save boundary',()=>{
  const live=start('siphon');live.running=true;live.autoFlask=true;live.playerHp=15;live.mana=10;
  advanceGame(live,2);
  const offline=roundTrip(live);
  claimOffline(offline,30);
  for(let i=0;i<120;i++)advanceGame(live,.25);
  const report=survivalReport(live);
  assert.ok(report.flasks>0&&report.lifeLeech>0&&report.manaLeech>0);
  assert.equal(report.seconds,32);
  assert.deepEqual(survivalReport(offline),report);
});
