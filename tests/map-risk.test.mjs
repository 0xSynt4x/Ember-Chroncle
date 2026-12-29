import test from 'node:test';
import assert from 'node:assert/strict';
import {MAP_MODS} from '../src/core/data.mjs';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {inflictPlayerAilment,newPlayerAilments} from '../src/combat/player-ailments.mjs';
import {critBonus,mapModAllowed,mapModValue,mapRiskText,validMapMod} from '../src/game/map-risk.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {generateMap} from '../src/core/systems.mjs';
import {createTestGame} from './helpers.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const byId=id=>MAP_MODS.find(mod=>mod.id===id);
const reload=state=>deserializeGame(serializeGame(state));

function mapReady(seed=1,layout=0,tier=6){
  const state=createTestGame('ranger',seed);
  state.level=100;state.zoneId=state.highestZone=state.bosses.length-1;state.bosses[state.bosses.length-1]=1;
  const map=generateMap(state,tier,'magic',layout);
  map.mods=[{id:'empowered',value:mapModValue(byId('empowered'),tier,0)}];
  state.maps.push(map);
  assert.ok(perform(state,'map-start',{id:map.id}).ok);
  return state;
}

test('map risk rolls follow tier bands and validate the shared Deadliness percentile',()=>{
  const deadliness=byId('deadliness'),empowered=byId('empowered');
  for(const [tier,min,max,ailment] of [[1,160,200,0],[5,160,200,0],[6,260,300,.15],[10,260,300,.15],[11,360,400,.2],[16,360,400,.2]]){
    const value=mapModValue(deadliness,tier,.5);
    assert.equal(value,Math.floor((min+max)/2)/100);
    assert.equal(validMapMod(deadliness,tier,value),true);
    assert.equal(mapModAllowed(empowered,tier),ailment>0);
    assert.equal(mapModValue(empowered,tier,.99),ailment);
    assert.equal(validMapMod(empowered,tier,ailment),ailment>0);
    if(ailment)assert.equal(validMapMod(empowered,tier,ailment+.01),false);
    const multiMin=tier<=5?30:tier<=10?36:41;
    const multiMax=tier<=5?35:tier<=10?40:45;
    const expected=Math.round(multiMin+(multiMax-multiMin)*((value*100-min)/(max-min)))/100;
    assert.equal(critBonus(tier,value),expected);
  }
  assert.equal(validMapMod(deadliness,6,2.601),false);
  assert.equal(validMapMod(deadliness,6,1.6),false);
  assert.equal(mapRiskText({layout:0,tier:6},empowered,.15),'区域元素命中有 15% 几率造成点燃');
  assert.equal(mapRiskText({layout:1,tier:6},empowered,.15),'区域元素命中有 15% 几率造成冰冻和冰缓');
  assert.match(mapRiskText({tier:6},deadliness,2.6),/暴击几率提高 260%，暴击倍率 \+36%/);
});

test('generated maps only roll risks allowed for their tier and rarity',()=>{
  let lowTierEmpowered=false,highTierEmpowered=false;
  for(const tier of [1,6,11,16]){
    for(let sample=0;sample<40;sample++){
      const seed=700+tier*100+sample;
      const a=generateMap(createGame('ranger',seed),tier,'rare',0);
      const b=generateMap(createGame('ranger',seed),tier,'rare',0);
      assert.deepEqual(a,b);
      assert.ok(a.mods.length>=4&&a.mods.length<=6);
      for(const mod of a.mods){
        const definition=byId(mod.id);
        assert.ok(definition);
        assert.equal(mapModAllowed(definition,tier),true);
        assert.equal(validMapMod(definition,tier,mod.value),true);
      }
      if(tier<6)lowTierEmpowered ||= a.mods.some(mod=>mod.id==='empowered');
      else highTierEmpowered ||= a.mods.some(mod=>mod.id==='empowered');
    }
  }
  assert.equal(lowTierEmpowered,false);
  assert.equal(highTierEmpowered,true);
});

test('empowered risk only changes stats while its map is active',()=>{
  const state=mapReady(11);
  assert.equal(getStats(state).enemyAilmentChance,.15);
  assert.deepEqual(reload(state).playerAilments,newPlayerAilments());
  assert.ok(perform(state,'map-abandon',{id:state.activeMap.item.id}).ok);
  assert.equal(getStats(state).enemyAilmentChance,0);
  assert.equal(state.activeMap,null);
});

test('idle combat in an empowered map can inflict only that region’s ailment',()=>{
  for(const [layout,keys] of [[0,['ignite']],[1,['freeze','chill']],[2,['shock']]]){
    const state=mapReady(503+layout,layout);state.playerHp=1e9;
    assert.equal(getStats(state).enemyAilmentChance,.15);
    for(let i=0;i<40&&!state.enemy;i++)advanceGame(state,.25);
    assert.ok(state.enemy,'map combat should start from idle simulation');
    state.enemy.interval=.25;state.enemy.damage=100;state.enemy.hp=state.enemy.maxHp=1e9;
    state.activeMap.item.mods=[{id:'empowered',value:1}];
    const seen=new Set();
    for(let swing=0;swing<320&&!keys.some(key=>seen.has(key));swing++){
      advanceGame(state,.25);
      for(const candidate of ['ignite','freeze','chill','shock'])if(state.playerAilments[candidate]>0)seen.add(candidate);
    }
    assert.ok(keys.some(key=>seen.has(key)),`${keys.join('/')} should eventually be inflicted`);
    assert.ok([...seen].every(key=>keys.includes(key)));
    assert.equal(state.running,true);
  }
});

test('elemental ailment avoidance prevents the matching map risk',()=>{
  const state=mapReady(8,1);
  const base={enemyAilmentChance:1,elementalAilmentAvoidance:0,freezeAvoidance:0,chillAvoidance:0,igniteAvoidance:0,shockAvoidance:0};
  const always=()=>0;
  inflictPlayerAilment(state,{...base,elementalAilmentAvoidance:1},100,false,always);
  assert.deepEqual(state.playerAilments,newPlayerAilments());
  inflictPlayerAilment(state,{...base,chillAvoidance:1},100,false,always);
  assert.equal(state.playerAilments.freeze,1);
  assert.equal(state.playerAilments.chill,0);
});

test('idle enemy swings respect evasion and block before map ailments are applied',()=>{
  function swingSummary(seed,evasionRating,block){
    const state=mapReady(seed,0);state.playerHp=1e9;
    state.activeMap.item.mods=[];
    state.equipment.helmet.base.evasionRating=evasionRating;
    state.equipment.offhand.base.block=block;
    const stats=getStats(state);
    for(let i=0;i<40&&!state.enemy;i++)advanceGame(state,.25);
    state.enemy.interval=.25;state.enemy.damage=.01;state.enemy.hp=state.enemy.maxHp=1e9;state.enemyTimer=0;
    let hits=0,blocks=0;
    for(let swing=0;swing<160;swing++){
      advanceGame(state,.25);
      if(state.recent.hitTaken===state.elapsed)hits++;
      if(state.recent.block===state.elapsed)blocks++;
    }
    return {state,stats,hits,blocks};
  }
  const ordinary=swingSummary(88,0,0);
  const evasive=swingSummary(88,1e6,0);
  const blocking=swingSummary(88,0,.9);
  assert.ok(evasive.stats.evasion>.45);
  assert.ok(evasive.hits<ordinary.hits*.7,`${evasive.hits} evasion hits vs ${ordinary.hits} ordinary hits`);
  assert.ok(blocking.stats.block>.7);
  assert.ok(blocking.blocks>90,`${blocking.blocks} blocked swings`);
  assert.equal(blocking.stats.enemyAilmentChance,0);

  const spellBlocked=createTestGame('scion',91);spellBlocked.playerHp=1e9;
  spellBlocked.level=100;spellBlocked.zoneId=spellBlocked.highestZone=spellBlocked.bosses.length-1;spellBlocked.bosses[spellBlocked.bosses.length-1]=1;
  const riskMap=generateMap(spellBlocked,6,'magic',0);
  riskMap.mods=[{id:'empowered',value:.15}];spellBlocked.maps.push(riskMap);
  assert.ok(perform(spellBlocked,'map-start',{id:riskMap.id}).ok);
  const shield=spellBlocked.equipment.offhand;shield.level=100;
  shield.prefixes=[makePobMod(shield,'ShieldSpellBlockPercentage4',()=>.999)];
  // The PoB Enlightened prefix is a 10–11% spell-block roll. Keep the
  // assertion tied to the source range instead of treating it as a 50% cap.
  assert.ok(getStats(spellBlocked).spellBlock>=.1);
  advanceGame(spellBlocked,.25);
  spellBlocked.enemy.interval=.25;spellBlocked.enemy.damage=.01;
  spellBlocked.enemy.hp=spellBlocked.enemy.maxHp=1e9;spellBlocked.enemyTimer=0;
  let spellBlocks=0;
  for(let swing=0;swing<240;swing++){
    const before={...spellBlocked.playerAilments};
    advanceGame(spellBlocked,.25);
    if(spellBlocked.recent.blockSpell===spellBlocked.elapsed){
      spellBlocks++;
      const expectedIgnite=Math.max(0,before.ignite-.25);
      assert.equal(spellBlocked.playerAilments.ignite,expectedIgnite,'a spell-blocked hit must not refresh ignite');
      if(!expectedIgnite)assert.equal(spellBlocked.playerAilments.rate,0);
    }
  }
  assert.equal(spellBlocks,0,'no generic spell portion in original composition');
});

test('map ailment state survives saves and is cleared on completion or abandonment',()=>{
  const active=mapReady(22,0);
  active.playerAilments={...newPlayerAilments(),ignite:4,rate:10};
  const saved=reload(active);
  assert.deepEqual(saved.playerAilments,active.playerAilments);

  const abandoned=reload(saved);
  assert.ok(perform(abandoned,'map-abandon',{id:abandoned.activeMap.item.id}).ok);
  assert.deepEqual(abandoned.playerAilments,newPlayerAilments());
  assert.deepEqual(reload(abandoned).playerAilments,newPlayerAilments());

  const finished=reload(saved);finished.playerHp=1e9;
  finished.activeMap.kills=39;
  advanceGame(finished,.25);
  assert.ok(finished.enemy?.isBoss);
  finished.enemy.hp=1;
  const mainGem=equippedGemGroups(finished).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(mainGem,'map fixture needs an equipped active gem');
  // Boss evasion is original-table now: keep swinging until a hit lands.
  for(let i=0;i<200&&finished.activeMap;i++){
    if(finished.enemy)finished.enemy.hp=1;
    gemRuntimeFor(finished,mainGem.instance.id).actionTimer=getStats(finished).interval;
    advanceGame(finished,.25);
  }
  assert.equal(finished.activeMap,null);
  assert.deepEqual(finished.playerAilments,newPlayerAilments());
});
