import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {POB_MOD_ROWS,POB_VEILED_ROWS,POB_BENCH_ROWS,POB_ESSENCES} from '../src/data/pob-mod-data.mjs';
import {makePobMod,parseLine,pobMod,pobModsForItem,pobModStats,pobModText,validatePobMod} from '../src/items/pob-mods.mjs';
import {drainHit} from '../src/combat/survival.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const low=()=>0;
const high=()=>.999999;
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} ≠ ${expected}`);
const reload=state=>deserializeGame(serializeGame(state));
const elementalSources=[
  ['fire','warlord','FireDamageESLeechSuffixInfluence1','FireDamageESLeechInfluence1','fireball'],
  ['cold','redeemer','ColdDamageESLeechSuffixInfluence1','ColdDamageESLeechInfluence1__','frost'],
  ['lightning','crusader','LightningDamageESLeechSufffixInfluence1','LightningDamageESLeechInfluence1_','lightning'],
];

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

function build(type='fire',skillId='fireball',withSource=true){
  const state=createGame('templar',615);
  state.level=100;
  equipGemAttributes(state);
  gear(state,'Simple Robe');
  const weapon=gear(state,'Driftwood Sceptre');
  weapon.sockets=createSocketLayout(['白'],[[0]]);
  weapon.prefixes=['LocalAddedFireDamage1','LocalAddedColdDamage1','LocalAddedLightningDamage1'].map(id=>makePobMod(weapon,id,high));
  assert.ok(weapon.prefixes.every(Boolean));
  const [,influence,id]=elementalSources.find(source=>source[0]===type);
  const amulet=state.equipment.amulet;
  amulet.influences=[influence];
  amulet.suffixes=amulet.suffixes.filter(affix=>affix.group!=='Dexterity');
  if(withSource)amulet.suffixes.push(makePobMod(amulet,id,high));
  const active=createGemInstance(state,skillId,{level:20});
  const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:active.id});
  assert.ok(socketed.ok,socketed.message);
  state.running=true;
  state.autoFlask=false;
  state.zoneId=5;
  state.highestZone=5;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e8,maxHp:1e8,interval:10,damage:0,isBoss:true});
  state.barrier=0;
  state.lastDamageAt=state.elapsed;
  state.enemyTimer=0;
  return state;
}

function hit(state){
  state.seed=10000;
  for(const active of equippedGemGroups(state).flatMap(group=>group.active)){
    gemRuntimeFor(state,active.instance.id).actionTimer=getStats(state).interval;
  }
  advanceGame(state,.25);
  assert.equal(state.lastHit?.at,state.elapsed);
  return state.lastHit.amount;
}

test('能盾偷取原文按 PoB flags 区分通用、法术与元素来源，条件原文保持完整匹配',(t)=>{
  let cache;
  try{cache=readFileSync(new URL('../PathOfBuilding-dev/src/Data/ModCache.lua',import.meta.url),'utf8');}
  catch(error){
    if(error.code==='ENOENT'){t.skip('local PoB source snapshot not present');return;}
    throw error;
  }
  for(const [text,stat,flags,name] of [
    ['0.75% of Damage Leeched as Energy Shield','energyShieldLeech',0,'DamageEnergyShieldLeech'],
    ['0.3% of Spell Damage Leeched as Energy Shield','spellEnergyShieldLeech',2,'DamageEnergyShieldLeech'],
    ['0.3% of Fire Damage Leeched as Energy Shield','fireEnergyShieldLeech',0,'FireDamageEnergyShieldLeech'],
    ['0.3% of Cold Damage Leeched as Energy Shield','coldEnergyShieldLeech',0,'ColdDamageEnergyShieldLeech'],
    ['0.3% of Lightning Damage Leeched as Energy Shield','lightningEnergyShieldLeech',0,'LightningDamageEnergyShieldLeech'],
  ]){
    assert.ok(cache.includes(`c["${text}"]={{[1]={flags=${flags},keywordFlags=0,name="${name}"`),text);
    const ranges=[];
    const effect=parseLine(text,'EnergyShieldLeech',ranges);
    assert.deepEqual(effect.stats,[stat]);
    assert.equal(effect.scope,'global');
    assert.equal(effect.scale,100);
  }
  for(const text of [
    '1% of Damage Leeched as Energy Shield against Frozen Enemies',
    '0.2% of Spell Damage Leeched as Energy Shield for each Curse on Enemy',
    '1% of Attack Damage Leeched as Energy Shield',
    'Minions Leech 1% of Damage as Energy Shield',
  ])assert.equal(parseLine(text,'EnergyShieldLeech',[]).stats,undefined,text);
});

test('源装备表只开放三条元素能盾偷取后缀，零权重前缀保留源数据',()=>{
  const rateRows=POB_MOD_ROWS.filter(row=>row[3].some(line=>line.includes('Leeched as Energy Shield')));
  assert.equal(rateRows.length,6);
  assert.equal(POB_VEILED_ROWS.filter(row=>row[3].some(line=>line.includes('Leeched as Energy Shield'))).length,0);
  assert.equal(POB_BENCH_ROWS.filter(row=>row[3].some(line=>line.includes('Leeched as Energy Shield'))).length,0);
  const essenceIds=new Set(POB_ESSENCES.flatMap(essence=>essence[4].map(([id])=>id)));
  assert.ok(rateRows.every(row=>!essenceIds.has(row[0])));
  for(const [type,influence,id,disabled] of elementalSources){
    const state=createGame('templar',641);
    const item=gear(state,'Paua Amulet');
    item.influences=[influence];
    const pool=pobModsForItem(item);
    const definition=pool.find(mod=>mod.id===id);
    assert.deepEqual([definition.side,definition.level,definition.tier,definition.weight],['suffixes',68,1,500]);
    assert.deepEqual(definition.ranges,[{min:.2,max:.4,step:.01}]);
    assert.equal(definition.mapped,true);
    assert.equal(pobMod(disabled).mapped,true);
    assert.equal(pool.some(mod=>mod.id===disabled),false);
    assert.equal(makePobMod(item,disabled,low),null);
    assert.equal(makePobMod({...item,level:67},id,low),null);
    assert.equal(makePobMod({...item,influences:[]},id,low),null);
    for(let roll=0;roll<21;roll++){
      const affix=makePobMod(item,id,()=>(roll+.25)/21);
      const value=Number((.2+roll*.01).toFixed(2));
      assert.deepEqual(affix.values,[value]);
      assert.deepEqual(pobModStats(affix),{local:{},global:{[type+'EnergyShieldLeech']:value/100}});
      assert.ok(validatePobMod(item,'suffixes',affix));
      assert.doesNotMatch(pobModText(affix),/未结算|NaN|undefined/);
      assert.throws(()=>validatePobMod(item,'prefixes',affix),/部位/);
    }
    const forged=makePobMod(item,id,low);
    forged.values[0]=.205;
    assert.throws(()=>validatePobMod(item,'suffixes',forged),/精度/);
  }
});

// Frost Pulse lands five projectile segments and Arc chains eight times;
// every segment hit creates its own leech instance.
const segmentCounts={heavy:1,fireball:1,frost:5,lightning:8};
for(const [type,,id,,spell] of elementalSources){
  for(const skillId of ['heavy',spell]){
    test(`${type} 能盾偷取装备按 ${skillId} 的实际减伤后元素份额建立实例`,()=>{
      const state=build(type,skillId);
      const stats=getStats(state),breakdown={};
      assert.ok(stats.gemLayout.mainActive);
      near(stats[type+'EnergyShieldLeech'],.004);
      assert.equal(stats.energyShieldLeech,0);
      assert.equal(stats.spellEnergyShieldLeech,0);
      const damage=hit(state);
      // The panel damageParts include unscaled weapon physical damage;
      // the share must come from the parts the hit actually dealt.
      outgoing(state,state.enemy,100,state.lastHit.activeDamageParts,undefined,stats,breakdown);
      const rawShare=stats.damageParts[type]/Object.values(stats.damageParts).reduce((sum,value)=>sum+value,0);
      assert.ok(breakdown[type+'Share']>0);
      if(skillId==='heavy')assert.notEqual(breakdown[type+'Share'],rawShare);
      assert.equal(state.lastHit.segment,segmentCounts[skillId]);
      assert.equal(state.leech.energyShield.length,segmentCounts[skillId],id);
      const amount=Math.min(damage*breakdown[type+'Share']*.004,stats.energyShield*.1);
      // Chain segments roll damage individually, so an instance may
      // start below the final segment's amount; none may exceed it.
      near(Math.max(...state.leech.energyShield.map(instance=>instance.remaining)),amount);
      for(const instance of state.leech.energyShield){
        assert.ok(instance.remaining<=amount+1e-8);
        near(instance.rate,stats.energyShield*.02);
        near(instance.time,instance.remaining/(stats.energyShield*.02));
      }
      assert.deepEqual(reload(state).leech,state.leech);
    });
  }
}

test('元素能盾偷取只取对应伤害与实际目标损失，召唤和持续伤害不给玩家创建实例',()=>{
  const wrong=build('cold','fireball');
  assert.equal(getStats(wrong).damageParts.cold,0);
  hit(wrong);
  assert.deepEqual(wrong.leech.energyShield,[]);
  const overkill=build('fire','fireball');
  overkill.enemy.hp=.01;
  near(hit(overkill),.01);
  near(overkill.leech.energyShield[0].remaining,.01*.004);
  const summon=build('fire','summon');
  const summonStats=getStats(summon);
  assert.equal(summonStats.fireEnergyShieldLeech,0);
  drainHit(summon,summonStats,1e7,0,{fireShare:1});
  assert.deepEqual(summon.leech.energyShield,[]);
  // Scorching Ray (void) deals no hit at all; use Fireball's hit + ignite.
  const burning=build('fire','fireball');
  hit(burning);
  assert.equal(burning.leech.energyShield.length,1);
  burning.leech.energyShield=[];
  burning.enemy.ailments=[{kind:'ignite',rate:100,remaining:4}];
  advanceGame(burning,.25);
  assert.ok(burning.enemy.dotDamage>0);
  assert.deepEqual(burning.leech.energyShield,[]);
});

test('源势力装备的能盾偷取总上限独立于单次恢复速度，项链与手套可叠加',()=>{
  const state=build('fire','fireball',false);
  const amulet=state.equipment.amulet;
  amulet.influences=['crusader'];
  const glove=gear(state,'Wool Gloves');
  glove.influences=['crusader'];
  const entries=[
    [amulet,'MaximumEnergyShieldLeechRateHighSuffixInfluence1',68,15,25],
    [glove,'MaximumEnergyShieldLeechRateSuffixInfluence1',75,15,15],
  ];
  for(const [item,id,level,min,max] of entries){
    const definition=pobModsForItem(item,'suffixes').find(mod=>mod.id===id);
    assert.ok(definition?.mapped);
    assert.deepEqual([definition.level,definition.tier,definition.weight],[level,1,250]);
    assert.deepEqual(definition.ranges,[{min,max,step:1}]);
    const affix=makePobMod(item,id,high);
    item.suffixes.push(affix);
    near(pobModStats(affix).global.energyShieldLeechCapPct,max/100);
  }
  const stats=getStats(state);
  near(stats.energyShieldLeechCapPct,.4);
  near(stats.energyShieldLeechCap,stats.energyShield*.14);
  near(stats.energyShieldLeechSpeedPct,0);
  assert.deepEqual(reload(state).equipment,state.equipment);
});

test('能盾偷取途中保存后在线与离线逐帧一致，换下唯一来源清除实例',()=>{
  const state=build('fire','fireball');
  hit(state);
  const save=serializeGame(state),online=deserializeGame(save),offline=deserializeGame(save);
  for(let tick=0;tick<80;tick++)advanceGame(online,.25);
  claimOffline(offline,20);
  assert.deepEqual(offline,online);
  const stats=getStats(state);
  drainHit(state,stats,1e6,0,{fireShare:1});
  const active=structuredClone(state.leech);
  assert.ok(active.energyShield.length>0);
  const removed=perform(state,'unequip',{id:state.equipment.amulet.id});
  assert.ok(removed.ok,removed.message);
  assert.deepEqual(state.leech.energyShield,[]);
  assert.throws(()=>reload({...state,leech:active}),/偷取/);
});
