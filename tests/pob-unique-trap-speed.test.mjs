import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, serializeGame} from '../src/core/engine.mjs';
import {applyPobUnique, POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {newRunes, runeClock, tickRunes} from '../src/skills/runes.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
function freshGame(){
  const game=createGame('witch',5812);
  game.level=100;
  equipGemAttributes(game);
  return game;
}
function wear(game,name,target,roll=0){
  const def=POB_UNIQUES.find(item=>item.english===name);
  assert.ok(def,name);
  const slot=target??(def.slot==='ring'?'ring1':def.slot);
  const item=generateItem(game,100,'unique',def.slot==='weapon'?'weapon':slot,def.weaponType,def.id);
  game.equipment[slot]=applyPobUnique(item,def.id,()=>roll);
  return item;
}

test('both hand uniques transfer positive or negative cast speed and survive a save round trip',()=>{
  for(const [hand,source,amount] of [
    ["Architect's Hand",'Timetwist',.15],
    ["Slavedriver's Hand",'Plume of Pursuit',-.3],
  ]){
    const game=freshGame();
    const baseCastSpeed=getStats(game).castSpeed;
    wear(game,hand,'gloves',0);
    wear(game,source,source==='Timetwist'?'ring1':'helmet',1);
    const stats=getStats(game);
    near(stats.castSpeed-baseCastSpeed,amount);
    near(stats.trapThrowSpeed,-.2);
    assert.equal(stats.castSpeedAppliesToTrapThrowingSpeed,1);
    near(runeClock('trap',stats).throwSpeed,1+stats.trapThrowSpeed+stats.castSpeed);

    const restored=deserializeGame(serializeGame(game));
    const restoredStats=getStats(restored);
    assert.equal(restored.equipment.gloves.uniqueId,game.equipment.gloves.uniqueId);
    near(restoredStats.castSpeed,stats.castSpeed);
    near(restoredStats.trapThrowSpeed,stats.trapThrowSpeed);
    assert.equal(restoredStats.castSpeedAppliesToTrapThrowingSpeed,1);
    near(runeClock('trap',restoredStats).throwSpeed,runeClock('trap',stats).throwSpeed);
  }
});

test('aggregated cast speed applies once to trap timing and follows a glove swap',()=>{
  const game=freshGame();
  const baseCastSpeed=getStats(game).castSpeed;
  wear(game,"Architect's Hand",'gloves',0);
  wear(game,'Timetwist','ring1',1);
  wear(game,'Stone of Lazhwar','amulet',1);
  wear(game,'Plume of Pursuit','helmet',1);

  const stats=getStats(game);
  near(stats.castSpeed-baseCastSpeed,.05);
  near(stats.trapThrowSpeed,-.2);
  const clock=runeClock('trap',stats);
  near(clock.throwSpeed,1+stats.trapThrowSpeed+stats.castSpeed);
  near(clock.throwSpeed,.85+baseCastSpeed);

  const restored=deserializeGame(serializeGame(game));
  const restoredStats=getStats(restored);
  near(restoredStats.castSpeed,stats.castSpeed);
  near(runeClock('trap',restoredStats).throwSpeed,clock.throwSpeed);

  game.running=true;
  advanceGame(game,.25);
  game.running=false;
  Object.assign(game.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10});
  game.runes=newRunes();
  game.runes.mode='trap';
  const steps=Math.ceil((.5-1e-9)/(.25*clock.throwSpeed));
  for(let i=1;i<steps;i++){
    tickRunes(game,stats,()=>{});
    assert.equal(game.runes.hits,0);
  }
  tickRunes(game,stats,()=>{});
  assert.equal(game.runes.hits,1);
  near(game.enemy.rune.timer,steps*.25*clock.throwSpeed-.5);

  wear(restored,"Slavedriver's Hand",'gloves',0);
  const swappedStats=getStats(restored);
  near(swappedStats.castSpeed,stats.castSpeed);
  near(runeClock('trap',swappedStats).throwSpeed,clock.throwSpeed);

  restored.equipment.gloves=null;
  const unequippedStats=getStats(restored);
  assert.equal(unequippedStats.castSpeedAppliesToTrapThrowingSpeed||0,0);
  near(runeClock('trap',unequippedStats).throwSpeed,1);
});
