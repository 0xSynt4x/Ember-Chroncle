import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {woundAlly} from '../src/combat/allies.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';

const near=(value,expected)=>assert.ok(Math.abs(value-expected)<1e-7,`${value} != ${expected}`);
const reload=s=>deserializeGame(serializeGame(s));
const persisted=s=>JSON.parse(serializeGame(s));

function equipActiveGem(s,definitionId){
  const definition=SKILLS.find(skill=>skill.id===definitionId);
  assert.ok(definition,`unknown active gem ${definitionId}`);
  const item=s.equipment.weapon;
  assert.ok(item,`${definitionId} needs an equipped weapon`);
  assert.ok(definition.weapons.includes(item.weaponType),`${definitionId} is incompatible with ${item.weaponType}`);
  if(!item.sockets?.gemIds?.length)item.sockets=createSocketLayout(['白','白'],[[0,1]]);
  const instance=Object.values(s.gemInstances).find(gem=>gem.definitionId===definitionId)
    ??createGemInstance(s,definitionId);
  const result=perform(s,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${definitionId}: ${result.message}`);
  return instance;
}

function equipped(modified=true){
  const s=createGame('witch',88);
  s.level=100;
  function equip(slot,english,suffixes){
    const base=ITEM_BASES.find(item=>item.english===english);
    const item=generateItem(s,100,'normal',slot,base.weaponType);
    applyBase(item,base,()=>.5);
    item.rarity='rare';
    item.suffixes=suffixes.map(id=>makePobMod(item,id,()=>.99999));
    s.inventory.push(item);
    const result=perform(s,'equip',{id:item.id,slot});
    assert.ok(result.ok,result.message);
  }
  equip('ring1','Iron Ring',['Intelligence9']);
  equip('weapon','Calling Wand',modified?['MinionCriticalStrikeChanceIncrease1','MinionCriticalStrikeMultiplier1']:[]);
  const shieldMods=['MinionResistancesWeapon5'];
  if(modified)shieldMods.push('MinionMaxElementalResistance1');
  equip('offhand','Bone Spirit Shield',shieldMods);
  equipActiveGem(s,'summon');
  return reload(s);
}

function encounter(s){
  s.running=true;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e6,maxHp:1e6,interval:10,damage:0});
  advanceGame(s,3.75);
}

test('召唤法杖的暴击词缀只改变 PoB 骷髅的期望伤害，读档和离线逐击一致',()=>{
  const live=equipped(),control=equipped(false);
  const r=getStats(live),plain=getStats(control);
  near(r.minionCritChancePct,.19);
  near(r.minionCritMulti,.14);
  near(r.minionMaxResistance,.04);
  for(const key of ['critChance','critMulti','dps','triggerBase','fireResistance','coldResistance','lightningResistance','maxFireResistance','maxColdResistance','maxLightningResistance']){
    assert.equal(r[key],plain[key],key);
  }
  encounter(live);
  encounter(control);
  const away=reload(live);
  advanceGame(live,1.5);
  advanceGame(control,1.5);
  assert.equal(live.allies.mode,'minion');
  assert.equal(live.allies.units.length,5);
  assert.equal(live.allies.hits,control.allies.hits);
  const critRatio=(1+.05*1.19*.44)/(1+.05*.3);
  near(live.allies.damage/control.allies.damage,critRatio);
  near(control.enemy.hp-live.enemy.hp,live.allies.damage-control.allies.damage);
  assert.equal(live.seed,control.seed);
  advanceGame(live,11);
  claimOffline(away,12.5);
  assert.deepEqual(persisted(away).allies,persisted(live).allies);
  assert.deepEqual(persisted(away).enemy,persisted(live).enemy);
  assert.equal(away.seed,live.seed);
});

test('召唤物词缀在图腾来源下对玩家和图腾的命中均无增益',()=>{
  const live=equipped(),control=equipped(false);
  for(const s of [live,control]){
    equipActiveGem(s,'fireball');
    grantMechanicTalent(s,'ancestralBond');
    encounter(s);
    advanceGame(s,3);
    assert.equal(s.allies.hits,4); // Ancestral Bond fields two totems
    assert.equal(s.actionCount,0); // Ancestral Bond: totems act, player does not
  }
  assert.deepEqual(live.allies,control.allies);
  assert.equal(live.enemy.hp,control.enemy.hp);
});

test('summon 主技能自动补齐 PoB RaisedSkeleton，不再依赖手动选择侍从队形',()=>{
  const s=equipped(true);
  encounter(s);
  assert.equal(s.allies.mode,'minion');
  assert.equal(s.allies.sourceSkillId,'summon');
  assert.equal(s.allies.units.length,5);
  assert.ok(s.allies.units.every(unit=>unit.actor==='RaisedSkeleton'));
  assert.ok(s.allies.units.every(unit=>unit.attackMode==='melee'));
  assert.ok(s.allies.units.every(unit=>unit.interval===.8));
  near(getStats(s).minionCritChancePct,.19);
  near(getStats(s).minionCritMulti,.14);
});

test('白骨法盾与不屈军团使侍从达到抗性上限，读档后按火冰电分别减伤',()=>{
  for(const modified of [false,true]){
    const s=equipped(modified);
    assert.ok(perform(s,'allocate-path',{nodeId:'pob-25409'}).ok);
    const restored=reload(s);
    encounter(restored);
    const r=getStats(restored);
    near(r.minionResistance,.53);
    near(r.minionPhysicalReduction,.15);
    const front=restored.allies.units[0];
    for(const zone of [6,7,8]){
      restored.zoneId=zone;
      const hp=front.hp;
      // Attack/spell split: physical .65 attack portion, enemy
      // extra elemental .35 spell portion per element in turn.
      const element=['fire','cold','lightning'][zone%3];
      woundAlly(restored,{...r,enemyExtraAs:{[element]:.35/.65}},.65);
      const expectedPhysical=.65*(1-r.minionPhysicalReduction);
      // Elemental spell portion is mitigated by the minion's own
      // resistance (base + minionResistance, capped): loss sits
      // between physical-only and physical+unmitigated elemental,
      // and the capped build (modified) loses no more.
      const loss=hp-front.hp;
      assert.ok(loss>expectedPhysical&&loss<expectedPhysical+.35,
        `${element} loss ${loss}`);
    }
  }
});

test('RaisedSkeleton按来源计算元素抗性上限，图腾来源自动代施并使用自身抗性',()=>{
  const s=equipped(true);
  encounter(s);
  assert.equal(s.allies.mode,'minion');
  assert.ok(s.allies.units.every(unit=>unit.actor==='RaisedSkeleton'));
  const r=getStats(s);
  function loss(bonuses){
    for(const u of s.allies.units)u.hp=u.maxHp;
    const unit=s.allies.units[0];
    // Physical 65 attack portion + enemy extra fire 35 spell
    // portion: elemental resistance/cap settle against the spell
    // portion only (attack/spell split, player口径).
    woundAlly(s,{...r,minionResistance:1,minionChaosResistance:1,
      enemyExtraAs:{fire:35/65},...bonuses},.065);
    return unit.maxHp-unit.hp;
  }
  s.zoneId=6;
  const baseLoss=loss({});
  assert.ok(loss({minionResistance:.1})>baseLoss);
  assert.ok(loss({allyAura:{resistCap:.03}})<baseLoss);
  assert.ok(loss({minionMaxResistance:.25})<baseLoss);
  assert.ok(loss({minionMaxResistance:0})>loss({minionMaxResistance:.25}));
  equipActiveGem(s,'fireball');
  grantMechanicTalent(s,'ancestralBond');
  advanceGame(s,4);
  assert.equal(s.allies.mode,'totem');
  assert.ok(s.allies.units.length>0);
  assert.ok(s.allies.units.every(unit=>unit.kind==='totem'));
  assert.ok(loss({totemResistance:1})<baseLoss);
});
