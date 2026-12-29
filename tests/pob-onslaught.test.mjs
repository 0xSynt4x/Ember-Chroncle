import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,getStats,advanceGame,serializeGame,deserializeGame,perform} from '../src/core/engine.mjs';
import {POB_UNIQUES,applyPobUnique,pobOnslaughtSources} from '../src/items/pob-uniques.mjs';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';

function hybridBody(game){
  // A random body can be evasion-only (zero armour), which makes the
  // Onslaught armour scaling unobservable; pin an armour/evasion base.
  const body=generateItem(game,100,'normal','body');
  applyBase(body,basesFor('body').find(base=>base.english==='Full Wyvernscale'),()=>.5);
  return body;
}
function socketSkill(game,skillId){
  if(!game.equipment.weapon?.sockets){
    game.equipment.weapon.sockets=createSocketLayout(['白','白'],[[0],[1]]);
  }
  const instance=createGemInstance(game,skillId);
  const result=perform(game,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${skillId}: ${result.message}`);
  return instance;
}
function mainRuntime(game){
  const active=equippedGemGroups(game).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(game,active.instance.id);
}

function wear(game,name,slot){
  const def=POB_UNIQUES.find(item=>item.english===name);
  const item=generateItem(game,100,'unique',slot,def.weaponType,def.id);
  game.equipment[slot]=applyPobUnique(item,def.id,()=>.5);
  return item;
}

test('Thrillsteel grants permanent 20% Onslaught speed and loses it when unequipped',()=>{
  const game=createGame('ranger',941);
  game.level=100;equipGemAttributes(game);
  const base=getStats(game);
  wear(game,'Thrillsteel','helmet');
  const stats=getStats(game);
  assert.equal(stats.attackSpeed,base.attackSpeed+.2);
  assert.equal(stats.castSpeed,base.castSpeed+.2);
  assert.equal(stats.movementSpeed,base.movementSpeed+.2);
  game.equipment.helmet=null;
  assert.equal(getStats(game).attackSpeed,base.attackSpeed);
});

test('Onslaught enables the mapped chill immunity and evasion rating modifiers',()=>{
  const game=createGame('ranger',723);
  game.level=100;equipGemAttributes(game);
  wear(game,'Thrillsteel','helmet');
  wear(game,'Three-step Assault','boots');
  wear(game,'Relentless Fury','weapon');
  const active=getStats(game);
  assert.equal(active.chillAvoidance,1);
  assert.ok(active.evasionRating>0);
  game.equipment.helmet=null;
  const inactive=getStats(game);
  assert.equal(inactive.chillAvoidance,0);
  assert.ok(inactive.evasionRating<active.evasionRating);
});

test('Three-step Assault Onslaught evasion bonus is applied once',()=>{
  const game=createGame('ranger',725);
  game.level=100;equipGemAttributes(game);
  wear(game,'Three-step Assault','boots');
  const inactive=getStats(game);
  game.onslaughtUntil=game.elapsed+4;
  const active=getStats(game);
  assert.equal(active.onslaughtEvasionPct,1);
  assert.ok(Math.abs(active.evasionRatingPct-inactive.evasionRatingPct-1)<1e-12);
  const baseMultiplier=1+inactive.dexterity*.002+inactive.evasionRatingPct;
  assert.ok(Math.abs(active.evasionRating-inactive.evasionRating*(baseMultiplier+1)/baseMultiplier)<1e-9);
});

test('Extractor Mentis rolls its own Onslaught chance on real enemy kills',()=>{
  let succeeded=false;
  for(let seed=1;seed<=40&&!succeeded;seed++){
    const game=createGame('ranger',seed);
    wear(game,'Extractor Mentis','amulet');
    game.running=true;
    advanceGame(game,.25);
    game.enemy.hp=1;
    mainRuntime(game).actionTimer=getStats(game).interval;
    advanceGame(game,.25);
    succeeded=game.onslaughtUntil>game.elapsed;
  }
  assert.ok(succeeded);
  const line=POB_UNIQUES.find(item=>item.english==='Extractor Mentis').lines.find(item=>item.onslaughtEvent==='kill');
  assert.equal(line.onslaughtChance,.1);
});

test('Tanu Ahi rolls Onslaught when real life leech fills unreserved life',()=>{
  const game=createGame('duelist',15838);
  game.level=100;
  equipGemAttributes(game);
  wear(game,'Relentless Fury','weapon');
  wear(game,'Tanu Ahi','gloves');
  socketSkill(game,'heavy');
  game.running=true;
  advanceGame(game,.25);
  game.enemy.hp=game.enemy.maxHp=1e9;
  game.enemy.damage=0;
  game.enemy.interval=10;
  const stats=getStats(game);
  // Deep enough that the creating tick cannot fill life and clear
  // the leech instance before the fill event below.
  game.playerHp=Math.max(1,stats.maxHp-500);
  mainRuntime(game).actionTimer=stats.interval;
  advanceGame(game,.25);
  assert.ok(game.leech.life.length,'the hit creates a real leech instance');
  // The proc is a 10% roll per fill event; repeat the fill in the
  // same game, re-arming a leech instance after each removal.
  let succeeded=false;
  for(let i=0;i<100&&!succeeded;i++){
    if(!game.leech.life.length)game.leech.life=[{remaining:10,rate:100,time:.1}];
    game.playerHp=getStats(game).maxHp-1;
    advanceGame(game,.25);
    succeeded=game.onslaughtUntil>game.elapsed;
  }
  assert.ok(succeeded);
  const line=POB_UNIQUES.find(item=>item.english==='Tanu Ahi').lines.find(item=>item.onslaughtEvent==='leechFilled');
  assert.equal(line.onslaughtChance,.1);
});

test('Daresso Onslaught scales per Endurance Charge, persists after unequip, and uses the saved game clock',()=>{
  const game=createGame('ranger',327);
  game.level=100;
  equipGemAttributes(game);
  game.playerHp=getStats(game).maxHp;
  const baseAttackSpeed=getStats(game).attackSpeed;
  const daresso=wear(game,"Daresso's Defiance",'body');
  game.level=70;
  // Daresso itself is the endurance source (charge on kill); there is
  // no warcry selection or orb strategy action any more.
  assert.equal(perform(game,'orb',{id:'clear'}).ok,false);
  game.charges.stacks.endurance=[10,10];
  game.charges.stats.generated=2;
  assert.equal(POB_UNIQUES.find(item=>item.english==="Daresso's Defiance").lines.find(line=>line.onslaughtEvent==='hitTaken').onslaughtPerEndurance,true);
  game.running=true;
  advanceGame(game,.25);
  game.enemy.hp=game.enemy.maxHp=1e9;
  game.enemy.interval=.25;
  game.enemy.damage=1;
  for(let i=0;i<20&&game.onslaughtUntil===0;i++){
    game.enemyTimer=game.enemy.interval;
    advanceGame(game,.25);
  }
  assert.ok(game.onslaughtUntil>game.elapsed);
  assert.equal(getStats(game).attackSpeed,baseAttackSpeed+.2*(1+pobOnslaughtSources(game).effect));
  assert.ok(perform(game,'unequip',{id:daresso.id}).ok);
  assert.equal(getStats(game).attackSpeed,baseAttackSpeed+.2*(1+pobOnslaughtSources(game).effect));
  const loaded=deserializeGame(serializeGame(game));
  assert.equal(loaded.onslaughtUntil,game.onslaughtUntil);
  advanceGame(loaded,game.onslaughtUntil-game.elapsed+.25);
  assert.equal(getStats(loaded).attackSpeed,baseAttackSpeed);
});

test('Mutewind Pennant starts Onslaught when an automated warcry finishes casting',()=>{
  const game=createGame('duelist',468);
  game.level=70;
  equipGemAttributes(game);
  socketSkill(game,'heavy');
  wear(game,'Mutewind Pennant','offhand');
  // Gem warcries only: socket Intimidating Cry and let it auto-cast.
  const cry=createGemInstance(game,'pob-intimidating-cry',{level:20});
  assert.ok(perform(game,'gem-socket',{slot:'weapon',index:1,id:cry.id}).ok);
  game.running=true;
  game.mana=getStats(game).manaCap;
  advanceGame(game,.25);
  game.enemy.hp=game.enemy.maxHp=1e6;
  advanceGame(game,3);
  assert.ok(game.onslaughtUntil>game.elapsed);
});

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

test('allocated Onslaught passives scale active effect, armour, evasion, and real kill procs',()=>{
  const game=createGame('ranger',2107);
  game.level=100;
  equipGemAttributes(game);
  game.equipment.body=hybridBody(game);
  allocate(game,18703);
  const allocated=getStats(game);
  assert.equal(allocated.onslaughtEffectPct,.6);
  assert.equal(allocated.onslaughtArmourPct,.3);
  assert.equal(allocated.onslaughtEvasionPct,.3);
  assert.equal(allocated.onslaughtOnKillChance,.1);

  const passiveBase=getStats(game);
  game.onslaughtUntil=game.elapsed+4;
  const passiveActive=getStats(game);
  assert.ok(Math.abs(passiveActive.attackSpeed-passiveBase.attackSpeed-.32)<1e-12);
  assert.ok(passiveActive.armor>passiveBase.armor);
  assert.ok(passiveActive.evasionRating>passiveBase.evasionRating);

  const expiryGame=createGame('ranger',2108);
  expiryGame.level=100;
  equipGemAttributes(expiryGame);
  expiryGame.equipment.body=hybridBody(expiryGame);
  allocate(expiryGame,53002);
  const expiryBase=getStats(expiryGame);
  expiryGame.onslaughtUntil=expiryGame.elapsed+4;
  const active=getStats(expiryGame);
  assert.ok(Math.abs(active.attackSpeed-expiryBase.attackSpeed-.23)<1e-12);
  assert.ok(Math.abs(active.castSpeed-expiryBase.castSpeed-.23)<1e-12);
  assert.ok(Math.abs(active.movementSpeed-expiryBase.movementSpeed-.23)<1e-12);
  expiryGame.running=true;
  advanceGame(expiryGame,.25);
  Object.assign(expiryGame.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  const loaded=deserializeGame(serializeGame(expiryGame));
  assert.equal(getStats(loaded).attackSpeed,active.attackSpeed);
  advanceGame(loaded,4.25);
  assert.equal(getStats(loaded).attackSpeed,expiryBase.attackSpeed);
  assert.equal(getStats(loaded).onslaughtActive,false);

  let procGame;
  for(let seed=1;seed<=100;seed++){
    const candidate=createGame('ranger',seed);
    candidate.level=100;
    allocate(candidate,18703);
    candidate.running=true;
    advanceGame(candidate,.25);
    candidate.enemy.hp=1;
    mainRuntime(candidate).actionTimer=getStats(candidate).interval;
    advanceGame(candidate,.25);
    if(candidate.onslaughtUntil>candidate.elapsed){procGame=candidate;break;}
  }
  assert.ok(procGame,'a seeded ordinary kill should trigger the 10% Onslaught passive in the seed sample');
  assert.equal(procGame.onslaughtUntil,procGame.elapsed+4);
});
