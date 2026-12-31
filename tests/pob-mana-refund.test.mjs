import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase,rollImplicits} from '../src/items/item-bases.mjs';
import {ITEM_BASE_UNSUPPORTED_IMPLICITS} from '../src/data/item-base-data.mjs';
import {POB_UNIQUES,applyPobUnique} from '../src/items/pob-uniques.mjs';
import {castAutomaticMinionAction,castMinion,tickAllies} from '../src/combat/allies.mjs';
import {random,supportBonuses} from '../src/core/systems.mjs';
import {paymentPool,paySkillCost} from '../src/combat/survival.mjs';
import {bagCard,itemDetail} from '../src/items/wardrobe.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';

const BASES=['Leyline Gloves','Aetherwind Gloves','Nexus Gloves'];
const SUCCESS_SEED=1,FAILURE_SEED=123456,STEP=.25;
const refundMod=item=>item.implicits.find(mod=>mod.stat==='manaCostRefundChance');
const reload=s=>deserializeGame(serializeGame(s));
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,`${actual} != ${expected}`);
const act=(s,type,payload)=>{const result=perform(s,type,payload);assert.ok(result.ok,result.message);};
const record=(enemy,kind,amount)=>{enemy[kind==='dot'?'dotDamage':'directDamage']+=amount;};

function character(english=BASES[0],skillId='fireball',roll=0,supports=[]){
  const s=createGame('scion',7021);
  s.level=100;equipGemAttributes(s);
  socketSkillGroup(s,skillId,supports);
  const def=ITEM_BASES.find(base=>base.english===english);
  const item=applyBase(generateItem(s,100,'normal','gloves'),def,()=>roll);
  s.inventory.push(item);act(s,'equip',{id:item.id});
  const r=getStats(s);s.playerHp=r.maxHp;s.mana=r.manaCap;s.autoFlask=false;for(const slot of s.flasks)slot.mode='off';
  return s;
}

function readyCombat(s,seed=SUCCESS_SEED){
  s.running=true;advanceGame(s,STEP);
  assert.ok(s.enemy);
  Object.assign(s.enemy,{hp:1e8,maxHp:1e8,damage:0,interval:10});
  s.enemyTimer=0;armPrimarySkill(s);s.seed=seed;
}

function expectedRoll(seed,chance){
  const probe={seed},draw=random(probe);
  return {seed:probe.seed,success:draw<chance};
}

function resources(s){
  return {seed:s.seed,mana:s.mana,playerHp:s.playerHp,barrier:s.barrier};
}

function combatState(s){
  const snapshot=structuredClone(s);
  for(const field of ['lastSaved','log','sequence'])delete snapshot[field];
  return snapshot;
}

function socketSkillGroup(s,skillId,supportIds=[],level=20){
  const slot=supportIds.length>2?'body':'weapon';
  if(!s.equipment[slot])s.equipment[slot]=generateItem(s,1,'normal',slot);
  const item=s.equipment[slot],count=Math.max(2,supportIds.length+1);
  const indexes=Array.from({length:supportIds.length+1},(_,index)=>index);
  item.sockets=createSocketLayout(Array(count).fill('白'),supportIds.length?[indexes]:[[0],[1]]);
  for(const equipped of Object.values(s.equipment)){
    if(equipped?.id!==item.id&&equipped?.sockets)equipped.sockets.gemIds.fill(null);
  }
  const active=createGemInstance(s,skillId,{level});
  const activeResult=perform(s,'gem-socket',{slot,index:0,id:active.id});
  assert.ok(activeResult.ok,activeResult.message);
  for(const [offset,id] of supportIds.entries()){
    const support=createGemInstance(s,id,{level});
    const result=perform(s,'gem-socket',{slot,index:offset+1,id:support.id});
    assert.ok(result.ok,result.message);
  }
  return active;
}

function armPrimarySkill(s){
  const interval=getStats(s).interval;
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'the primary gem should remain equipped');
  gemRuntimeFor(s,active.instance.id).actionTimer=interval;
}

test('three PoB glove implicits keep all six rolls, the max-Mana penalty, display and save validation',()=>{
  const sourceUrl=new URL('../PathOfBuilding-dev/src/Data/Bases/gloves.lua',import.meta.url);
  const source=existsSync(sourceUrl)?readFileSync(sourceUrl,'utf8'):null;
  for(const [index,english] of BASES.entries()){
    const def=ITEM_BASES.find(base=>base.english===english);
    const id=['GainManaOnManaPaidManaCost1','GainManaOnManaPaidManaCost2','GainManaOnManaPaidManaCost3____'][index];
    if(source){
      const block=source.split(`itemBases[${JSON.stringify(english)}] = {`)[1]?.split('\n}')[0];
      assert.ok(block.includes("30% reduced maximum Mana\\n(25-30)% chance when you pay a Skill's Cost to gain that much Mana"),english);
      assert.ok(block.includes(JSON.stringify(id)),english);
    }
    assert.ok(!ITEM_BASE_UNSUPPORTED_IMPLICITS.some(row=>row.english===english));
    for(let percent=25;percent<=30;percent++){
      const rng=()=>(percent-25+.1)/6;
      const implicit=rollImplicits(def,rng);
      assert.deepEqual(implicit.map(mod=>[mod.id,mod.stat,mod.value,mod.min,mod.max]),[
        [id,'manaPct',-.3,-.3,-.3],
        [id,'manaCostRefundChance',percent/100,.25,.3],
      ],english);
      const s=character(english,'fireball',rng()),item=s.equipment.gloves,r=getStats(s);
      near(r.manaCostRefundChance,percent/100);near(r.manaPct,-.3);
      assert.equal(r.maxMana,Math.round((34+s.level*6+Math.floor(r.intelligence/2)+r.bonusMana)*.7));
      assert.ok(bagCard(s,item,String).includes(`返还等量魔力的几率 +${percent}%`));
      assert.match(itemDetail(s,item,undefined,String,{advanced:true}).html,/范围 25%–30%/);
      const saved=reload(s);
      assert.deepEqual(saved.equipment.gloves,item);
      near(getStats(saved).manaCostRefundChance,percent/100);
    }
    const s=character(english);
    for(const value of [.249,.301,.255,NaN,Infinity]){
      const invalid=structuredClone(s);refundMod(invalid.equipment.gloves).value=value;
      assert.throws(()=>reload(invalid),/基底词缀/,english+' rejects '+value);
    }
    for(const change of [mod=>{mod.min=.24;},mod=>{mod.max=.31;},mod=>{mod.stat='manaPct';},mod=>{mod.id='other';}]){
      const invalid=structuredClone(s);change(refundMod(invalid.equipment.gloves));
      assert.throws(()=>reload(invalid),/基底词缀/);
    }
    act(s,'unequip',{id:s.equipment.gloves.id});
    assert.equal(getStats(s).manaCostRefundChance,0);near(getStats(s).manaPct,0);
  }
  assert.deepEqual(ITEM_BASES.filter(base=>base.implicits.some(mod=>mod.stats.some(stat=>stat.id==='manaCostRefundChance'))).map(base=>base.english),BASES);
});

test('one deterministic roll refunds exactly the paid Mana, respects its available cap and uses the rolled chance',()=>{
  for(const english of BASES){
    for(const roll of [0,.999999]){
      const r=getStats(character(english,'fireball',roll));
      for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
        for(const cost of [1,17.5]){
          const s={seed,mana:80,playerHp:100,barrier:100};
          const expected=expectedRoll(seed,r.manaCostRefundChance);
          assert.equal(paySkillCost(s,{...r,manaCost:cost,manaCap:80,manaRecoveryMod:3},'mana'),true);
          near(s.mana,expected.success?80:80-cost);
          assert.equal(s.seed,expected.seed);assert.ok(s.mana<=80);
        }
      }
      const capped={seed:SUCCESS_SEED,mana:90};
      paySkillCost(capped,{...r,manaCost:20,manaCap:80},'mana');
      assert.equal(capped.mana,80);
    }
  }
  let between=1;
  while(true){const probe={seed:between},draw=random(probe);if(draw>=.25&&draw<.3)break;between++;}
  for(const [chance,expected] of [[.25,60],[.3,80]]){
    const s={seed:between,mana:80};
    paySkillCost(s,{manaCost:20,manaCostRefundChance:chance,manaCap:80},'mana');
    assert.equal(s.mana,expected);
  }
});

test('Mana reservations leave the refund in the unreserved pool and are not themselves paid skill costs',()=>{
  for(const english of BASES){
    const s=character(english,'fireball',.999999);
    if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
    s.equipment.body.sockets=createSocketLayout(['白'],[[0]]);
    const reservation=createGemInstance(s,'pob-vitality',{level:20});
    act(s,'gem-socket',{slot:'body',index:0,id:reservation.id});
    act(s,'gem-reservation',{instanceId:reservation.id,pool:'mana'});
    const r=getStats(s);
    assert.ok(r.manaCap<r.maxMana);
    assert.equal(s.mana,r.manaCap);
    readyCombat(s,SUCCESS_SEED);
    const stats=getStats(s),beforeActions=s.actionCount;
    s.mana=stats.manaCap;armPrimarySkill(s);
    const control=structuredClone(s),expected=expectedRoll(s.seed,stats.manaCostRefundChance);
    refundMod(control.equipment.gloves).value=0;control.seed=expected.seed;
    advanceGame(s,STEP);advanceGame(control,STEP);
    assert.equal(s.actionCount,beforeActions+1);assert.equal(s.seed,control.seed);
    assert.equal(s.mana,stats.manaCap);assert.ok(s.mana<stats.maxMana);
    assert.equal(control.mana,stats.manaCap-stats.manaCost);
    const saved=reload(s);assert.equal(saved.mana,stats.manaCap);
    assert.equal(getStats(saved).manaCap,stats.manaCap);
  }
});

test('life, barrier, zero cost and failed payments neither refund nor advance the random state',()=>{
  const r={manaCost:20,manaCostRefundChance:.3,manaCap:100};
  for(const [effect,pool,resource] of [['bloodMagic','playerHp','playerHp'],['eldritchBattery','eldritchBattery','barrier']]){
    const s={seed:SUCCESS_SEED,mana:40,playerHp:100,barrier:100};
    const stats={...r,[effect]:1};
    assert.equal(paymentPool(s,stats,false),pool);
    paySkillCost(s,stats,pool);
    assert.equal(s[resource],80);assert.equal(s.mana,40);assert.equal(s.seed,SUCCESS_SEED);
  }
  // Blood Magic has no mana fallback; EB with an empty shield pays mana.
  const blood={seed:SUCCESS_SEED,mana:40,playerHp:r.manaCost,barrier:100};
  assert.equal(paymentPool(blood,{...r,bloodMagic:1},false),null);
  const eb={seed:SUCCESS_SEED,mana:40,playerHp:100,barrier:0};
  assert.equal(paymentPool(eb,{...r,eldritchBattery:1},false),'eldritchBattery');
  paySkillCost(eb,{...r,eldritchBattery:1,manaCostRefundChance:0},'eldritchBattery');
  assert.equal(eb.mana,20);
  for(const pool of ['mana','playerHp','barrier']){
    const s={seed:SUCCESS_SEED,mana:40,playerHp:100,barrier:100},before=resources(s);
    assert.ok(paySkillCost(s,{...r,manaCost:0},pool));assert.deepEqual(resources(s),before);
  }
  for(const [pool,cost] of [[null,20],['mana',41],['playerHp',101],['barrier',101],['mana',-1]]){
    const s={seed:SUCCESS_SEED,mana:40,playerHp:100,barrier:100},before=resources(s);
    assert.equal(paySkillCost(s,{...r,manaCost:cost},pool),false);assert.deepEqual(resources(s),before);
  }
  const unequipped={seed:SUCCESS_SEED,mana:40};
  paySkillCost(unequipped,{...r,manaCostRefundChance:0},'mana');
  assert.equal(unequipped.mana,20);assert.equal(unequipped.seed,SUCCESS_SEED);
});

test('the player spell loop rolls once for a paid cast even with Spell Echo repeats',()=>{
  for(const english of BASES){
    for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
      const s=character(english,'fireball',.999999,['echo']);readyCombat(s,seed);
      const r=getStats(s);s.mana=r.manaCap/2;
      const before=s.mana,actions=s.actionCount,expected=expectedRoll(seed,r.manaCostRefundChance);
      // Start the no-implicit control after the refund draw, aligning later hit RNG.
      const control=structuredClone(s);refundMod(control.equipment.gloves).value=0;control.seed=expected.seed;
      advanceGame(s,STEP);advanceGame(control,STEP);
      assert.equal(s.actionCount,actions+1);assert.equal(s.seed,control.seed);
      near(s.mana,before+r.manaRegen*STEP-(expected.success?0:r.manaCost));
      near(s.mana-control.mana,expected.success?r.manaCost:0);
      assert.equal(s.enemy.directDamage,control.enemy.directDamage);
    }
  }
});

test('main-skill minion summons refund their real payment once per cast, including multi-minion casts',()=>{
  for(const english of BASES){
    for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
      const s=character(english,'summon');readyCombat(s,seed);
      const r=getStats(s);s.mana=r.manaCap/2;
      const before=s.mana,actions=s.actionCount,probe=structuredClone(s);probe.elapsed+=STEP;
      assert.ok(castMinion(probe,r,supportBonuses(probe,r)));
      const expected=expectedRoll(probe.seed,r.manaCostRefundChance);
      advanceGame(s,STEP);
      assert.equal(s.actionCount,actions+1);assert.ok(s.allies.units.length>=2);
      assert.equal(s.seed,expected.seed);
      near(s.mana,before+r.manaRegen*STEP-(expected.success?0:r.manaCost));
    }
  }
});

function prepareAutomatic(english,skillId){
  const s=character(english,'summon');readyCombat(s);
  const r=getStats(s);assert.ok(castMinion(s,r,supportBonuses(s,r)));
  socketSkillGroup(s,skillId);
  // Offerings need corpses, which need Desecrate socketed (2026-12-31).
  const desecrate=createGemInstance(s,'pob-desecrate',{level:20});
  act(s,'gem-socket',{slot:'weapon',index:1,id:desecrate.id});
  gemRuntimeFor(s,desecrate.id).cooldownRemaining=10000;
  s.allies.corpses=2;s.allies.corpsesProduced=2;
  armPrimarySkill(s);s.enemyTimer=0;
  for(const unit of s.allies.units){unit.travel=10;unit.timer=0;}
  return s;
}

test('automatic Offerings and Dark Pact pay and refund through their active loops',()=>{
  for(const [english,skillId] of [[BASES[0],'flesh-offering'],[BASES[1],'bone-offering'],
    [BASES[2],'spirit-offering'],[BASES[0],'dark-pact']]){
    for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
      const s=prepareAutomatic(english,skillId);s.seed=seed;
      const r=getStats(s);s.mana=r.manaCap/2;
      const before=s.mana,actions=s.actionCount,expected=expectedRoll(seed,r.manaCostRefundChance);
      advanceGame(s,STEP);
      assert.equal(s.allies.lastAutoAction?.skillId,skillId);assert.equal(s.actionCount,actions+1);
      assert.equal(s.allies.lastAutoAction.manaCost,r.manaCost);
      near(s.mana,before+r.manaRegen*STEP-(expected.success?0:r.manaCost));
      if(skillId.endsWith('offering'))assert.equal(s.seed,expected.seed);
    }
  }
});

test('socketed warcry gem refunds once when it pays and never rerolls after save/reload',()=>{
  for(const english of BASES){
    for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
      const s=character(english,'pob-intimidating-cry');readyCombat(s,seed);
      const cry=equippedGemGroups(s).flatMap(group=>group.active)[0].instance;
      const r=getStats(s),cost=r.manaCost;s.mana=r.manaCap/2;
      const before=s.mana,expected=expectedRoll(seed,r.manaCostRefundChance);
      advanceGame(s,STEP);
      assert.equal(s.activeEffects.filter(effect=>effect.definitionId==='pob-intimidating-cry').length,1);
      assert.equal(gemRuntimeFor(s,cry.id).castCount,1);assert.equal(s.seed,expected.seed);
      near(s.mana,before+r.manaRegen*STEP-(expected.success?0:cost));
      const saved=reload(s),paid=saved.mana;
      advanceGame(saved,.5);
      assert.equal(gemRuntimeFor(saved,cry.id).castCount,1);assert.equal(saved.seed,expected.seed);
      near(saved.mana,paid+r.manaRegen*.5);
    }
  }
});

test('warcry gem life/barrier payments and unavailable payments do not consume a refund roll',()=>{
  for(const [effect,pool] of [['bloodMagic','playerHp'],['eldritchBattery','barrier']]){
    const s=character(BASES[0],'pob-intimidating-cry');
    if(effect==='eldritchBattery'){
      // Barrier payments need a real energy-shield pool above the cost.
      s.equipment.body=applyBase(generateItem(s,100,'normal','body'),
        ITEM_BASES.find(base=>base.english==='Vaal Regalia'),()=>0);
    }
    readyCombat(s);
    grantMechanicTalent(s,effect);
    const cry=equippedGemGroups(s).flatMap(group=>group.active)[0].instance;
    const r=getStats(s),cost=r.manaCost;s[pool]=100;s.seed=SUCCESS_SEED;
    if(pool==='barrier')s.lastDamageAt=s.elapsed;
    const mana=s.mana;advanceGame(s,STEP);
    assert.equal(gemRuntimeFor(s,cry.id).castCount,1);
    near(s[pool],100-cost+(pool==='playerHp'?r.regen*STEP:0));
    near(s.mana,pool==='playerHp'?mana:mana+r.manaRegen*STEP);
    assert.equal(s.seed,SUCCESS_SEED);
  }
  const s=character(BASES[0],'pob-intimidating-cry');readyCombat(s);s.mana=0;s.seed=SUCCESS_SEED;
  advanceGame(s,STEP);
  assert.equal(s.activeEffects.length,0);assert.equal(s.seed,SUCCESS_SEED);
  near(s.mana,getStats(s).manaRegen*STEP);
});

test('automatic Convocation refunds its independent six-Mana payment without repeating during recall',()=>{
  for(const seed of [SUCCESS_SEED,FAILURE_SEED]){
    const s=character();readyCombat(s,seed);
    s.allies.mode='pack';
    s.allies.units=[{hp:1,maxHp:100,timer:0,travel:1}];
    const r={...getStats(s),convocationLevel:1},expected=expectedRoll(seed,r.manaCostRefundChance);
    s.mana=100;tickAllies(s,r,record);
    assert.equal(s.allies.convocationAt,s.elapsed);assert.equal(s.seed,expected.seed);
    assert.equal(s.mana,expected.success?100:94);
    s.elapsed+=STEP;tickAllies(s,r,record);
    assert.equal(s.seed,expected.seed);assert.equal(s.mana,expected.success?100:94);
  }
});

test('a free player cast and failed real casts never gain Mana or consume the refund draw',()=>{
  const free=character();
  const praxis=POB_UNIQUES.find(item=>item.english==='Praxis');
  const ring=generateItem(free,100,'unique','ring1',undefined,praxis.id);applyPobUnique(ring,praxis.id,()=>0);
  free.inventory.push(ring);act(free,'equip',{id:ring.id,slot:'ring1'});socketSkillGroup(free,'fireball',[],1);
  readyCombat(free);const r=getStats(free);assert.equal(r.manaCost,0);free.mana=0;
  const control=structuredClone(free);refundMod(control.equipment.gloves).value=0;
  advanceGame(free,STEP);advanceGame(control,STEP);
  near(free.mana,r.manaRegen*STEP);assert.equal(free.seed,control.seed);assert.equal(free.actionCount,control.actionCount);
  for(const skillId of ['fireball','summon','flesh-offering']){
    const s=skillId==='flesh-offering'?prepareAutomatic(BASES[0],skillId):character(BASES[0],skillId);
    if(skillId!=='flesh-offering')readyCombat(s);
    const stats=getStats(s);s.mana=0;s.seed=SUCCESS_SEED;const actions=s.actionCount;
    assert.ok(stats.manaCost>stats.manaRegen*STEP);advanceGame(s,STEP);
    assert.equal(s.actionCount,actions);assert.equal(s.seed,SUCCESS_SEED);near(s.mana,stats.manaRegen*STEP);
  }
  const blocked=prepareAutomatic(BASES[0],'flesh-offering');blocked.allies.units=[];
  const before=resources(blocked);assert.equal(castAutomaticMinionAction(blocked,getStats(blocked),record),false);
  assert.deepEqual(resources(blocked),before);
});

test('all three bases preserve refund RNG and combat after save/reload and offline settlement',()=>{
  for(const english of BASES){
    const s=character(english,'fireball',.999999);readyCombat(s,329087);
    if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
    s.equipment.body.sockets=createSocketLayout(['白'],[[0]]);
    const cry=createGemInstance(s,'pob-intimidating-cry',{level:20});
    act(s,'gem-socket',{slot:'body',index:0,id:cry.id});
    s.mana=getStats(s).manaCap/2;
    const uninterrupted=reload(s),resumed=reload(s),offline=reload(s);
    const initialSeed=uninterrupted.seed,initialActions=uninterrupted.actionCount;
    for(let tick=0;tick<32;tick++)advanceGame(uninterrupted,STEP);
    advanceGame(resumed,4);const loaded=reload(resumed);
    assert.equal(loaded.seed,resumed.seed);assert.equal(loaded.mana,resumed.mana);advanceGame(loaded,4);
    claimOffline(offline,8);
    assert.notEqual(uninterrupted.seed,initialSeed);assert.ok(uninterrupted.actionCount>initialActions);
    const normalizedFull=reload(uninterrupted),normalizedResumed=reload(loaded),normalizedOffline=reload(offline);
    assert.deepEqual(combatState(normalizedResumed),combatState(normalizedFull),english+' resumed');
    assert.deepEqual(combatState(normalizedOffline),combatState(normalizedFull),english+' offline');
    assert.ok(normalizedOffline.mana>=0&&normalizedOffline.mana<=getStats(normalizedOffline).manaCap);
  }
});

test('a real automatic Offering cast also continues identically after saving and offline settlement',()=>{
  for(const english of BASES){
    const s=character(english,'summon',.999999);readyCombat(s,3217);
    advanceGame(s,STEP);
    assert.ok(s.allies.units.length>=2);
    socketSkillGroup(s,'flesh-offering');
    const desecrate=createGemInstance(s,'pob-desecrate',{level:20});
    act(s,'gem-socket',{slot:'weapon',index:1,id:desecrate.id});
    gemRuntimeFor(s,desecrate.id).cooldownRemaining=10000;
    s.allies.corpses=2;armPrimarySkill(s);s.seed=SUCCESS_SEED;
    s.mana=getStats(s).manaCap/2;advanceGame(s,STEP);
    assert.equal(s.allies.lastAutoAction?.skillId,'flesh-offering');
    const uninterrupted=reload(s),resumed=reload(s),offline=reload(s);
    for(let tick=0;tick<32;tick++)advanceGame(uninterrupted,STEP);
    advanceGame(resumed,4);const loaded=reload(resumed);advanceGame(loaded,4);
    claimOffline(offline,8);
    const expected=reload(uninterrupted);
    assert.deepEqual(combatState(reload(loaded)),combatState(expected),english+' resumed');
    assert.deepEqual(combatState(reload(offline)),combatState(expected),english+' offline');
  }
});
