import assert from 'node:assert/strict';
import test from 'node:test';
import {advanceGame,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {prepareSupportSockets} from './support-fixtures.mjs';

const STEP=.25;
const POB_NODE=29381;

function allocate(game,pobId){
  const target=TREE_NODES.find(node=>node.pobId===pobId);
  assert.ok(target,`missing passive #${pobId}`);
  const allocated=new Set(game.allocated);
  const route=shortestTalentRoute([...allocated],game.classId,target.id);
  assert.ok(route.length,`#${pobId} must be reachable`);
  for(const nodeId of route){
    if(allocated.has(nodeId))continue;
    const result=perform(game,'allocate-path',{nodeId});
    assert.ok(result.ok,`${nodeId}: ${result.message}`);
    allocated.add(nodeId);
  }
}

function build(skillId,seed){
  const game=createGame('scion',seed);
  game.level=100;
  equipGemAttributes(game);
  if(skillId){
    const skill=SKILLS.find(candidate=>candidate.id===skillId);
    assert.ok(skill,`missing skill ${skillId}`);
    game.gems[skillId].level=20;
    if(!skill.weapons.includes(game.equipment.weapon?.weaponType)){
      const weapon=generateItem(game,1,'normal','weapon',skill.weapons[0]);
      game.inventory.push(weapon);
      const equipped=perform(game,'equip',{id:weapon.id,slot:'weapon'});
      assert.ok(equipped.ok,equipped.message);
    }
    const selected=perform(game,'skill',{skillId});
    assert.ok(selected.ok,selected.message);
    assert.equal(getStats(game).gemLayout.mainActive,true);
  }
  allocate(game,POB_NODE);
  return game;
}

function startEncounter(game){
  const stats=getStats(game);
  game.playerHp=stats.maxHp;
  game.mana=stats.manaCap;
  game.running=true;
  game.autoFlask=false;
  advanceGame(game,STEP);
  assert.ok(game.enemy,'combat should create an enemy');
  Object.assign(game.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
}

function advanceUntil(game,predicate,message,seconds=45){
  const deadline=game.elapsed+seconds;
  while(!predicate(game)&&game.elapsed<deadline){
    advanceGame(game,STEP);
  }
  assert.ok(predicate(game),message);
}

function addPhantasmSupport(game){
  prepareSupportSockets(game,1);
  game.gems['summon-phantasm'].level=20;
  game.gemQuality['summon-phantasm']=20;
  const result=perform(game,'support',{id:'summon-phantasm'});
  assert.ok(result.ok,result.message);
}

function chanceOfNode(value){
  const node=TREE_NODES.find(candidate=>candidate.pobId===POB_NODE);
  assert.ok(node,`missing passive #${POB_NODE}`);
  const original=node.stats.minionOnslaughtOnKillChance;
  node.stats.minionOnslaughtOnKillChance=value;
  return ()=>{node.stats.minionOnslaughtOnKillChance=original;};
}

test('Ravenous Horde gives a minion four seconds of Onslaught after its kill and preserves the timer on save/load',()=>{
  const restoreChance=chanceOfNode(1);
  try{
    const game=build('summon-zombie',49381);
    assert.equal(getStats(game).minionOnslaughtOnKillChance,1);
    startEncounter(game);
    advanceUntil(game,state=>state.allies.units.some(unit=>unit.hp>0),
      'Summon Zombie should create an active minion');

    const kills=game.kills;
    game.enemy.hp=game.enemy.maxHp=1;
    game.enemy.damage=0;
    game.attackTimer=Number.MAX_SAFE_INTEGER;
    advanceUntil(game,state=>state.kills>kills,
      'a minion should kill the low-health target');

    const buffed=game.allies.units.find(unit=>unit.hp>0&&unit.onslaughtUntil>game.elapsed);
    assert.ok(buffed,'the killing minion should receive Onslaught');
    assert.equal(buffed.onslaughtUntil,game.elapsed+4);
    advanceGame(game,STEP);
    assert.ok(game.enemy,'combat should create the next target');
    game.enemy.hp=game.enemy.maxHp=1e9;
    game.enemy.damage=0;
    game.enemy.interval=10;

    const attackBuffed=structuredClone(game);
    const attackControl=structuredClone(game);
    const attackBuffedUnit=attackBuffed.allies.units.find(unit=>unit.id===buffed.id);
    const attackControlUnit=attackControl.allies.units.find(unit=>unit.id===buffed.id);
    attackBuffedUnit.travel=attackControlUnit.travel=0;
    attackBuffedUnit.timer=attackControlUnit.timer=0;
    attackControlUnit.onslaughtUntil=0;
    tickAllies(attackBuffed,getStats(attackBuffed),()=>{});
    tickAllies(attackControl,getStats(attackControl),()=>{});
    assert.ok(Math.abs(attackBuffedUnit.timer-attackControlUnit.timer-.05)<1e-8,
      'Onslaught should add 20% attack speed for a 0.25-second tick');

    const moveBuffed=structuredClone(game);
    const moveControl=structuredClone(game);
    const moveBuffedUnit=moveBuffed.allies.units.find(unit=>unit.id===buffed.id);
    const moveControlUnit=moveControl.allies.units.find(unit=>unit.id===buffed.id);
    moveBuffedUnit.travel=moveControlUnit.travel=10;
    moveBuffedUnit.timer=moveControlUnit.timer=0;
    moveControlUnit.onslaughtUntil=0;
    tickAllies(moveBuffed,getStats(moveBuffed),()=>{});
    tickAllies(moveControl,getStats(moveControl),()=>{});
    assert.ok(Math.abs(moveControlUnit.travel-moveBuffedUnit.travel-.05)<1e-8,
      'Onslaught should add 20% movement speed for a 0.25-second travel tick');

    const savedAt=game.elapsed;
    const loaded=deserializeGame(serializeGame(game));
    const loadedUnit=loaded.allies.units.find(unit=>unit.id===buffed.id);
    assert.ok(loadedUnit);
    assert.equal(loadedUnit.onslaughtUntil,buffed.onslaughtUntil);
    assert.equal(loaded.elapsed,savedAt);

    advanceGame(game,4.25);
    advanceGame(loaded,4.25);
    const liveAfter=game.allies.units.find(unit=>unit.id===buffed.id);
    const loadedAfter=loaded.allies.units.find(unit=>unit.id===buffed.id);
    assert.ok(liveAfter&&loadedAfter,'the buffed minion should survive the remaining timer');
    assert.equal(loadedAfter.onslaughtUntil,liveAfter.onslaughtUntil);
    assert.equal(loadedAfter.timer,liveAfter.timer);
    assert.equal(loadedAfter.travel,liveAfter.travel);
    assert.ok(game.elapsed>=buffed.onslaughtUntil);
    assert.equal(liveAfter.onslaughtUntil,buffed.onslaughtUntil);
  }finally{
    restoreChance();
  }
});

test('a normal player kill does not grant minion Onslaught',()=>{
  const restoreChance=chanceOfNode(1);
  try{
    const game=build('cleave',49382);
    addPhantasmSupport(game);
    assert.equal(getStats(game).minionOnslaughtOnKillChance,1);
    startEncounter(game);
    for(let attempt=0;attempt<20&&!game.allies.units.some(unit=>unit.family==='support-phantasm');attempt++){
      if(!game.enemy)advanceGame(game,STEP);
      game.enemy.hp=game.enemy.maxHp=1;
      game.enemy.damage=0;
      game.enemy.interval=10;
      game.attackTimer=getStats(game).interval;
      const kills=game.kills;
      advanceUntil(game,state=>state.kills>kills,'the player should finish the setup target');
    }
    assert.ok(game.allies.units.some(unit=>unit.family==='support-phantasm'),
      'player hits on killed targets should create a living minion');
    for(const unit of game.allies.units){
      unit.attackMode='none';
      unit.onslaughtUntil=0;
    }

    if(!game.enemy)advanceGame(game,STEP);
    const kills=game.kills;
    game.enemy.hp=game.enemy.maxHp=1;
    game.enemy.damage=0;
    game.enemy.interval=10;
    game.attackTimer=getStats(game).interval;
    advanceUntil(game,state=>state.kills>kills,'the player should kill the target');
    assert.ok(game.allies.units.some(unit=>unit.family==='support-phantasm'&&unit.hp>0),
      'a living minion should remain during the player kill');
    assert.ok(game.allies.units.every(unit=>unit.onslaughtUntil<=game.elapsed),
      'a player kill should not grant Onslaught to living minions');
  }finally{
    restoreChance();
  }
});
