import test from 'node:test';
import assert from 'node:assert/strict';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {applyAuras} from '../src/skills/auras.mjs';
import {advanceGame,createGame,getStats,generateItem,perform} from '../src/core/engine.mjs';
import {makePobMod,pobMod,pobModStats,pobModText,validatePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {tickAllies} from '../src/combat/allies.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,String(actual)+' != '+String(expected));
function selected(id,pool='mana',level=20){
  const source=resolvePobPersistentAuraGem(id,level,0);
  return {id,instanceId:id+'-'+pool,pool,level,stats:source.stats,reservation:source.reservation};
}
function installAura(state,id='pob-zealotry'){
  state.level=Math.max(state.level,100);
  equipGemAttributes(state);
  const instance=createGemInstance(state,id,{level:20});
  const result=perform(state,'gem-socket',{slot:'weapon',index:1,id:instance.id});
  assert.ok(result.ok,`${id}: ${result.message}`);
  return instance;
}
function installSkill(state,id){
  const instance=createGemInstance(state,id,{level:20});
  const result=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${id}: ${result.message}`);
  return instance;
}

function addWeapon(state,baseName,id){
  const base=ITEM_BASES.find(entry=>entry.english===baseName);
  assert.ok(base,baseName);
  const item=generateItem(state,100,'normal','weapon',base.weaponType);
  applyBase(item,base,()=>0);
  item.rarity='rare';item.influences=['redeemer'];
  item.sockets=createSocketLayout(['白','白','白'],[[0,1,2]]);
  const affix=makePobMod(item,id,()=>.5);
  assert.ok(affix,id);
  item[pobMod(id).side].push(affix);
  assert.ok(validatePobMod(item,pobMod(id).side,affix));
  state.equipment.weapon=item;
  return affix;
}

test('Redemption weapon aura-damage modifiers keep PoB values and hand restrictions',()=>{
  for(const [baseName,id,wrongId,value] of [
    ['Rusted Hatchet','DamageFromAurasWeaponInfluence1','DamageFromAurasTwoHandWeaponInfluence1',.02],
    ['Stone Axe','DamageFromAurasTwoHandWeaponInfluence1','DamageFromAurasWeaponInfluence1',.04],
  ]){
    const state=createGame('duelist',8131);
    const affix=addWeapon(state,baseName,id);
    assert.equal(makePobMod(state.equipment.weapon,wrongId,()=>.5),null);
    const definition=pobMod(id);
    assert.equal(definition.mapped,true,id);
    assert.deepEqual(pobModStats(affix).global,{auraDamagePct:value});
    assert.match(pobModText(affix),/技能光环为你和友军提高伤害/);
    assert.equal(definition.lines[0],      `Auras from your Skills grant ${value*100}% increased Damage to you and Allies`);
  }
});

test('active auras apply the modifier to the player and covered allies, while inactive or suspended auras do not',()=>{
  const state=createGame('duelist',8132);
  state.level=100;
  addWeapon(state,'Rusted Hatchet','DamageFromAurasWeaponInfluence1');
  installAura(state);
  const active=getStats(state);
  near(active.skillAuraDamagePct,.02);
  near(active.allyAura.damagePct,.01);
  const withoutWeaponMod=structuredClone(state);
  withoutWeaponMod.equipment.weapon.suffixes=[];
  const baseline=getStats(withoutWeaponMod);
  near(active.globalIncrease-baseline.globalIncrease,.02);
  assert.ok(active.globalIncrease>baseline.globalIncrease);
  assert.ok(active.damagePct>baseline.damagePct);

  const inactive=structuredClone(state);
  assert.ok(perform(inactive,'gem-unsocket',{slot:'weapon',index:1}).ok);
  const inactiveStats=getStats(inactive);
  near(inactiveStats.skillAuraDamagePct,0);
  assert.equal(inactiveStats.allyAura.damagePct,undefined);

  const suspended={level:20,intelligence:0,maxMana:100,manaCap:0,
    maxHp:1000,fullLife:1000,damagePct:0,auraDamagePct:.02,auraEffectPct:.5,
    armorPct:0,regen:0,accuracy:0,critChancePct:0,critChance:0,spellCritChancePct:0,spellDamagePct:0,
    attackSpeed:0,castSpeed:0,movementSpeed:0,manaRegen:0,manaRecoveryMod:1,manaRegenPct:0};
  applyAuras(suspended,suspended,null,[selected('pob-zealotry')]);
  assert.deepEqual(suspended.suspendedPersistentSkills,['pob-zealotry-mana']);
  near(suspended.skillAuraDamagePct,0);
  near(suspended.damagePct,0);
  assert.equal(suspended.allyAura.damagePct,undefined);
});

test('aura effect scaling applies to the weapon modifier once per active aura',()=>{
  const stats={level:20,intelligence:0,maxMana:1000,manaCap:1000,maxHp:1000,fullLife:1000,
    damagePct:0,auraDamagePct:.02,auraEffectPct:.5,
    elementalDamagePct:0,accuracy:0,critChance:0,critChancePct:0,armor:0,armorPct:0,evasionRating:0,regen:0,resistance:0,
    spellDamagePct:0,spellCritChancePct:0,attackSpeed:0,castSpeed:0,movementSpeed:0,manaRegen:0,manaRecoveryMod:1,manaRegenPct:0};
  applyAuras(stats,stats,null,[selected('pob-zealotry'),selected('pob-precision')]);
  near(stats.skillAuraDamagePct,.06);
  near(stats.damagePct,.06);
  near(stats.allyAura.damagePct,.03);
});

test('a summoned minion receives the shared aura damage increase in combat',()=>{
  const live=createGame('witch',8134);
  live.level=100;
  equipGemAttributes(live);
  addWeapon(live,'Calling Wand','DamageFromAurasWeaponInfluence1');
  installAura(live);
  installSkill(live,'summon');
  const control=structuredClone(live);
  control.equipment.weapon.suffixes=[];

  for(const state of [live,control]){
    state.running=true;
    advanceGame(state,.25);
    assert.ok(state.enemy);
    Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:100});
    advanceGame(state,4);
  }
  assert.equal(live.allies.mode,'minion');
  assert.ok(live.allies.units.length>0);
  const auraStats=getStats(live),controlStats=getStats(control);
  near(auraStats.allyAura.damagePct,.01);
  const damageBefore=live.allies.damage,controlBefore=control.allies.damage;
  advanceGame(live,1.5);advanceGame(control,1.5);
  const gained=live.allies.damage-damageBefore,controlGained=control.allies.damage-controlBefore;
  assert.ok(gained>controlGained);
  // At least the shared increased damage; Zealotry's ally spell-more
  // share now also reaches caster minions on top.
  assert.ok(gained/controlGained>(1+controlStats.minionPct+auraStats.allyAura.damagePct)/
    (1+controlStats.minionPct));
});

test('a totem receives shared aura damage instead of the player-only value',()=>{
  const live=createGame('witch',8135);
  live.level=100;equipGemAttributes(live);
  addWeapon(live,'Calling Wand','DamageFromAurasWeaponInfluence1');
  installSkill(live,'fireball');
  // mechanic-ally-totem was deleted; link the original Spell Totem support.
  assert.ok(perform(live,'support',{id:'pob-support-spell-totem'}).ok);
  live.equipment.body=generateItem(live,1,'normal','body');
  live.equipment.body.sockets=createSocketLayout(['白'],[[0]]);
  installAura(live,'pob-zealotry','body',0);
  assert.ok(perform(live,'skill',{skillId:'fireball'}).ok);
  const control=structuredClone(live);
  control.equipment.weapon.suffixes=[];
  for(const state of [live,control]){
    state.running=true;advanceGame(state,.25);
    Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:100});
    state.allies.mode='totem';
    state.allies.units=[{id:1,hp:1000,maxHp:1000,timer:1.25,travel:0,onslaughtUntil:0,kind:'totem'}];
    state.allies.ready=state.elapsed;
    state.allies.targetAt=state.enemy.startedAt;
  }
  const auraStats=getStats(live),controlStats=getStats(control);
  const before=live.allies.damage,controlBefore=control.allies.damage;
  tickAllies(live,auraStats,()=>{});tickAllies(control,controlStats,()=>{});
  const gained=live.allies.damage-before,controlGained=control.allies.damage-controlBefore;
  assert.ok(gained>controlGained);
  const totemAuraScale=(auraStats.globalIncrease-auraStats.skillAuraDamagePct+
    auraStats.allyAura.damagePct)/auraStats.globalIncrease;
  near(gained/controlGained,auraStats.triggerBase*totemAuraScale/controlStats.triggerBase);
});

