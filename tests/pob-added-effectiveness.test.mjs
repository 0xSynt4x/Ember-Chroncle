import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {gemAddedDamageEffectiveness} from '../src/skills/gem-levels.mjs';
import {effectiveGemLevel,nativeSkillDamage,supportBonuses} from '../src/core/systems.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {canSupport,SUPPORTS} from '../src/skills/skill-data.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {makePobMod,pobMod} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES,applyPobUnique} from '../src/items/pob-uniques.mjs';
import {createGemInstance, isGemAvailable} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const near = (actual,expected,label='') => assert.ok(Math.abs(actual-expected)<.003,label+' '+actual+' != '+expected);
const reload = state => deserializeGame(serializeGame(state));

function character(id,level=1,supports=[]) {
  const state = createGame('scion',7231);
  state.level = 100;
  equipGemAttributes(state);
  const skill = SKILLS.find(gem=>gem.id===id);
  const type = skill.tags.includes('攻击') ? skill.weapons[0] : 'wand';
  const weapon = generateItem(state,100,'normal','weapon',type);
  const base = ITEM_BASES.filter(item=>item.slot==='weapon'&&item.weaponType===type)
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0];
  applyBase(weapon,base,()=>0);
  state.inventory.push(weapon);
  const equipped = perform(state,'equip',{id:weapon.id,slot:'weapon'});
  assert.ok(equipped.ok,equipped.message);
  socketGemGroup(state,id,level,supports);
  assert.ok(getStats(state).gemLayout.mainActive,id);
  return state;
}

function socketGemGroup(state,skillId,level,supports=[]) {
  const slot=supports.length>2?'body':'weapon';
  if(!state.equipment[slot]) {
    const item=generateItem(state,1,'normal',slot);
    state.inventory.push(item);
    const equipped=perform(state,'equip',{id:item.id,slot});
    assert.ok(equipped.ok,equipped.message);
  }
  const main=Object.values(state.gemInstances).find(instance=>instance.definitionId===skillId)
    ??createGemInstance(state,skillId,{level});
  main.level=level;
  const instances=[main,...supports.map(id=>Object.values(state.gemInstances).find(instance=>instance.definitionId===id)
    ??createGemInstance(state,id))];
  const instanceIds=new Set(instances.map(instance=>instance.id));
  for(const [equipmentSlot,item] of Object.entries(state.equipment)) {
    for(const [index,id] of (item?.sockets?.gemIds??[]).entries()) {
      if(instanceIds.has(id)) {
        const removed=perform(state,'gem-unsocket',{slot:equipmentSlot,index});
        assert.ok(removed.ok,removed.message);
      }
    }
  }
  const item=state.equipment[slot];
  item.sockets=socketLayoutWithMainLink(Array(instances.length).fill('白'));
  for(const [index,instance] of instances.entries()) {
    const placed=perform(state,'gem-socket',{slot,index,id:instance.id});
    assert.ok(placed.ok,placed.message);
  }
  return main;
}

function addMod(item,id) {
  item.rarity = 'rare';
  const mod = makePobMod(item,id,()=>.99999);
  assert.ok(mod,id);
  item[pobMod(id).side].push(mod);
  return mod;
}

function typedIncrease(stats,type,attack=false) {
  return stats.globalIncrease+(stats[type+'Pct']||0)+stats.elementalDamagePct+(attack?stats.elementalAttackPct:0);
}

test('全部主技能的逐级附加伤害效用来自 PoB 等级字段，缺省使用 CalcOffence 的一',(t)=>{
  if (!existsSync(new URL('../PathOfBuilding-dev/src/Modules/CalcOffence.lua',import.meta.url))) { t.skip('local PoB source snapshot not present'); return; }
  const offence = readFileSync(new URL('../PathOfBuilding-dev/src/Modules/CalcOffence.lua',import.meta.url),'utf8');
  assert.match(offence,/grantedEffectLevel\.damageEffectiveness or skillData\.damageEffectiveness or 1/);
  let checked = 0;
  for (const {id} of SKILLS) {
    const data = GEM_LEVEL_DATA[id];
    const source = readFileSync(new URL('../PathOfBuilding-dev/src/Data/'+data.source,import.meta.url),'utf8').replaceAll('\r\n','\n');
    const start = source.indexOf('skills["'+data.effect+'"] = {\n');
    const block = source.slice(start,source.indexOf('\n}',start));
    assert.ok(start>=0,id);
    const skillOverrides = block.split('\n').filter(line=>line.includes('damageEffectiveness')&&!/^\s*\[\d+\] = \{/.test(line));
    assert.deepEqual(skillOverrides,[],id);
    const rows = [...block.matchAll(/^\t\t\[(\d+)\] = \{ ([^\n]*)/gm)];
    assert.equal(rows.length,40,id);
    assert.equal(data.addedDamageEffectiveness.length,rows.length,id);
    for (const [index,row] of rows.entries()) {
      assert.equal(Number(row[1]),index+1,id);
      const expected = Number(row[2].match(/\bdamageEffectiveness = ([\d.]+)/)?.[1]??1);
      assert.equal(data.addedDamageEffectiveness[index],expected,id+' Lv.'+(index+1));
      assert.equal(gemAddedDamageEffectiveness(id,index+1),expected,id);
      checked++;
    }
  }
  assert.equal(checked,SKILLS.length*40);
});

test('当前主技能的 1、20、40 级效用保留源数值，原生伤害增长系数独立保存',()=>{
  const expected = {
    split:[1.2,1.428,1.608],poison:[.55,.64,.74],tornado:[1,1.2,1.36],'ice-shot':[1.495,2.001,2.4],
    cleave:[1.794,5.112,11.743],double:[1.438,4.096,9.41],cyclone:[.816,1.5,2.04],
    reave:[2.327,5.346,10.409],heavy:[2.243,5.525,11.222],viper:[1.553,4.424,10.162],smite:[2.254,4.886,8.903],
    fireball:[3,4.8,4.8],frost:[2.9,3.7,3.7],lightning:[1.2,1.2,1.2],summon:[1,1,1],
    meteor:[.7,1,1],divine:[.75,.75,.75],void:[1,1,1],'soul-drain':[1.7,1.7,1.7],
  };
  for (const {id} of SKILLS) {
    // Legacy skills carry the imported column; traps/mines/banners restored
    // later only have PoB source level rows (absent field defaults to 1,
    // matching CalcOffence).
    const data=GEM_LEVEL_DATA[id];
    const table=data?.addedDamageEffectiveness
      ??data?.sourceLevelRows?.map(row=>row.sourceFields?.damageEffectiveness??1);
    const values=[1,20,40].map(level=>gemAddedDamageEffectiveness(id,level));
    if(expected[id])assert.deepEqual(values,expected[id],id);
    else if(table)for(const [index,level] of [1,20,40].entries())assert.equal(values[index],table[Math.min(level,table.length)-1],id+' Lv.'+level);
    else assert.ok(values.every(value=>Number.isFinite(value)&&value>0),id);
  }
  assert.equal(GEM_LEVEL_DATA.poison.effectiveness,8.1670999526978);
  assert.equal(GEM_LEVEL_DATA['soul-drain'].effectiveness,4.2814998626709);
  assert.equal(gemAddedDamageEffectiveness('tornado',1),1);
  assert.equal(gemAddedDamageEffectiveness('meteor',19),.9);
  assert.equal(gemAddedDamageEffectiveness('meteor',20),1);
});

test('附加效用等级边界固定在源表中，未知主技能和非数值等级拒绝解析',()=>{
  assert.equal(gemAddedDamageEffectiveness('poison',-3),.55);
  assert.equal(gemAddedDamageEffectiveness('poison',999),.74);
  assert.equal(gemAddedDamageEffectiveness('poison',20.9),.64);
  for (const value of [NaN,Infinity,-Infinity,'20']) {
    assert.throws(()=>gemAddedDamageEffectiveness('poison',value),/附加伤害效用等级无效/);
  }
  for (const id of ['missing','toString']) {
    assert.throws(()=>gemAddedDamageEffectiveness(id,1),/缺少 PoB 宝石附加伤害效用数据/);
  }
  // Known gems whose PoB rows omit damageEffectiveness use the CalcOffence
  // default of 1 instead of throwing.
  assert.equal(gemAddedDamageEffectiveness('mechanic-curse-frailty',1),1);
  assert.ok(gemAddedDamageEffectiveness('pob-bear-trap',1)>1);
});

test('可击中的非召唤主技能按自身效用结算附加冰霜，纯持续伤害技能拒绝该辅助',()=>{
  const addedCold=SUPPORTS.find(gem=>gem.id==='added-cold');
  // Discarded/deferred gems cannot be socketed; their level data stays
  // covered by the source-table assertions above.
  for (const {id,tags} of SKILLS.filter(skill=>!skill.tags.includes('召唤')&&isGemAvailable(skill.id))) {
    for (const requestedLevel of [1,20]) {
      // Detonate Mines caps at level 10 in PoB; clamp to its natural max.
      const level=Math.min(requestedLevel,GEM_LEVEL_DATA[id]?.naturalMaxLevel??20);
      const state = character(id,level);
      const plain = getStats(state);
      socketGemGroup(state,id,level,['added-cold']);
      const stats = getStats(state),support = supportBonuses(state,stats);
      const eligible = canSupport(addedCold,SKILLS.find(skill=>skill.id===id));
      // No-hit skills restored with traps/mines/banners: Conversion Trap
      // converts instead of damaging, Siphoning Trap is pure DoT, Detonate
      // Mines deals no damage itself, banners only buff. Added flat hit
      // damage must be rejected and leave damage untouched, like void.
      const noHit=['void','pob-conversion-trap','pob-siphoning-trap','pob-gem-detonate-mines',
        'pob-war-banner','pob-dread-banner','pob-defiance-banner'];
      if(noHit.includes(id)) {
        assert.equal(eligible,false,id+' cannot hit and is ineligible for Added Cold Damage');
        assert.deepEqual(stats.gemLayout.active,[],id+' has no hit channel for added flat damage');
        assert.deepEqual(stats.damageParts,plain.damageParts,id+' DoT-only damage is unchanged by added flat hit damage');
        assert.equal(stats.nativeDotRate,plain.nativeDotRate,id);
        continue;
      }
      assert.equal(eligible,true,id);
      assert.deepEqual(stats.gemLayout.active,['added-cold'],id);
      const raw = (support.addedCold.min+support.addedCold.max)/2;
      assert.ok(raw>0,id);
      const expected = raw*gemAddedDamageEffectiveness(id,level)*typedIncrease(stats,'cold',tags.includes('攻击'));
      near(stats.damageParts.cold-plain.damageParts.cold,expected,id+' Lv.'+level);
      const old = supportBonuses(state,stats).addedCold;
      state.actorLevel = 100;
      if(GEM_LEVEL_DATA[id])assert.equal(gemAddedDamageEffectiveness(id,level),GEM_LEVEL_DATA[id].addedDamageEffectiveness?.[level-1]??GEM_LEVEL_DATA[id].sourceLevelRows[level-1].sourceFields?.damageEffectiveness??1);
      assert.ok(supportBonuses(state,stats).addedCold.max>=old.max,id);
    }
  }
});

test('真实弓局部等级前缀提高当前主技能效用，切换连接部位和读档使用同一等级行',()=>{
  const state = character('poison',20,['added-cold']);
  const weapon = state.equipment.weapon;
  addMod(weapon,'LocalIncreaseSocketedGemLevel1');
  addMod(weapon,'LocalIncreaseSocketedBowGemLevel2');
  assert.equal(effectiveGemLevel(state,'poison',getStats(state)),23);
  assert.equal(nativeSkillDamage(state).addedEffectiveness,.66);
  const stats = getStats(state),support = supportBonuses(state,stats);
  const expected = (support.addedCold.min+support.addedCold.max)/2*gemAddedDamageEffectiveness('poison',effectiveGemLevel(state,'poison',stats))*typedIncrease(stats,'cold',true);
  near(stats.damageParts.cold,expected);
  assert.deepEqual(getStats(reload(state)),stats);
  const body = generateItem(state,1,'normal','body');
  const base = ITEM_BASES.filter(item=>item.slot==='body')
    .sort((a,b)=>Object.values(a.requirements||{}).reduce((sum,value)=>sum+value,0)-Object.values(b.requirements||{}).reduce((sum,value)=>sum+value,0))[0];
  applyBase(body,base,()=>0);
  body.sockets = socketLayoutWithMainLink(['白','白']);
  state.inventory.push(body);
  const equipped = perform(state,'equip',{id:body.id,slot:'body'});
  assert.ok(equipped.ok,equipped.message);
  assert.ok(perform(state,'socket',{id:'body'}).ok);
  const linkedIds=weapon.sockets.gemIds.filter(Boolean);
  for(const [index,id] of weapon.sockets.gemIds.entries()) {
    if(id)assert.ok(perform(state,'gem-unsocket',{slot:'weapon',index}).ok);
  }
  for(const [index,id] of linkedIds.entries())assert.ok(perform(state,'gem-socket',{slot:'body',index,id}).ok);
  assert.equal(effectiveGemLevel(state,'poison',getStats(state)),20);
  assert.equal(nativeSkillDamage(state).addedEffectiveness,.64);
  assert.deepEqual(getStats(reload(state)),getStats(state));
});

test('真实法术等级前缀和附加元素前缀使用同一最终主技能等级，攻击点伤不进入法术',()=>{
  const state = character('fireball',19);
  const weapon = state.equipment.weapon;
  addMod(weapon,'GlobalFireSpellGemsLevel1_');
  assert.equal(effectiveGemLevel(state,'fireball',getStats(state)),20);
  const plain = getStats(state);
  const cold = addMod(weapon,'SpellAddedColdDamage1');
  const lightning = addMod(weapon,'SpellAddedLightningDamage1');
  const stats = getStats(state);
  for (const [type,mod] of [['cold',cold],['lightning',lightning]]) {
    const expected = (mod.values[0]+mod.values[1])/2*4.8*typedIncrease(stats,type);
    near(stats.damageParts[type]-plain.damageParts[type],expected,type);
  }
  const beforeAttackFlat = getStats(state);
  addMod(state.equipment.ring1,'AddedFireDamage7');
  assert.deepEqual(getStats(state).damageParts,beforeAttackFlat.damageParts);
  assert.deepEqual(getStats(reload(state)),getStats(state));
});

test('真实攻击物理与元素前缀按主技能效用各结算一次，法术点伤不进入攻击',()=>{
  const state = character('cleave',20);
  const plain = getStats(state);
  const physical = addMod(state.equipment.ring1,'AddedPhysicalDamage4');
  const fire = addMod(state.equipment.ring1,'AddedFireDamage7');
  const stats = getStats(state),effectiveness = 5.112;
  const physicalIncrease = stats.globalIncrease+stats.physicalPct+stats.physicalAttackPct;
  near(stats.damageParts.physical-plain.damageParts.physical,(physical.values[0]+physical.values[1])/2*effectiveness*physicalIncrease);
  near(stats.damageParts.fire-plain.damageParts.fire,(fire.values[0]+fire.values[1])/2*effectiveness*typedIncrease(stats,'fire',true));
  assert.deepEqual(getStats(reload(state)),stats);
});

test('法术附加物理伤害与原生物理分开处理，真实长老前缀按神圣引导的 75% 效用结算',()=>{
  const state = character('divine',20);
  const weapon = state.equipment.weapon;
  weapon.influences = ['elder'];
  const plain = getStats(state);
  const mod = addMod(weapon,'SpellAddedPhysicalDamageWeaponUber3');
  const stats = getStats(state),raw = (mod.values[0]+mod.values[1])/2*.75;
  const physicalIncrease = stats.globalIncrease+stats.physicalPct;
  near(stats.damageParts.physical-plain.damageParts.physical,raw*.5*physicalIncrease);
  near(stats.damageParts.lightning-plain.damageParts.lightning,raw*.5*(physicalIncrease+stats.lightningPct+stats.elementalDamagePct));
  assert.deepEqual(getStats(reload(state)),stats);
});

test('真实传奇的通用元素点伤使用攻击与法术各自效用，玩家装备点伤不会转移给召唤',()=>{
  for (const id of ['cleave','fireball','summon']) {
    const state = character(id,20);
    const plain = getStats(state);
    const definition = POB_UNIQUES.find(item=>item.english==='Painseeker');
    const gloves = generateItem(state,100,'unique','gloves',undefined,definition.id);
    applyPobUnique(gloves,definition.id,()=>0);
    state.inventory.push(gloves);
    assert.ok(perform(state,'equip',{id:gloves.id}).ok);
    const stats = getStats(state),attack = id==='cleave';
    for (const type of ['fire','cold','lightning']) {
      const raw = ((stats[type+'Min']||0)+(stats[type+'Max']||0))/2;
      assert.ok(raw>0,id+' '+type);
      const expected = id==='summon'?0:raw*gemAddedDamageEffectiveness(id,20)*typedIncrease(stats,type,attack);
      near(stats.damageParts[type]-plain.damageParts[type],expected,id+' '+type);
    }
    assert.deepEqual(getStats(reload(state)),stats);
  }
});

test('原生持续伤害和角色覆盖等级独立于逐级附加点伤效用，三种附加辅助只提高命中',()=>{
  // PoB interpolation mode 3 rounds the base chaos damage per minute before conversion to DPS.
  for (const [id,defaultPerMinute,overridePerMinute,addedEffectiveness] of [
    ['poison',115627,32468,.64],
    ['soul-drain',230448,57307,1.7],
  ]) {
    const state = character(id,20);
    const plain = getStats(state),native = nativeSkillDamage(state);
    assert.equal(native.dot,defaultPerMinute/60,id);
    assert.equal(native.addedEffectiveness,addedEffectiveness,id);
    assert.ok(plain.nativeDotRate>0,id);
    socketGemGroup(state,id,20,['added-cold','added-lightning','added-chaos']);
    const stats = getStats(state);
    assert.ok(stats.damage>plain.damage,id);
    assert.equal(stats.nativeDotRate,plain.nativeDotRate,id);
    assert.equal(nativeSkillDamage(state).dot,native.dot,id);
    state.actorLevel = 50;
    const overridden = nativeSkillDamage(state);
    assert.equal(overridden.dot,overridePerMinute/60,id);
    assert.equal(overridden.addedEffectiveness,addedEffectiveness,id);
    near(getStats(state).nativeDotRate/plain.nativeDotRate,overridePerMinute/defaultPerMinute,id);
    delete state.actorLevel;
    assert.equal(nativeSkillDamage(state).dot,native.dot,id);
    assert.equal(getStats(state).nativeDotRate,plain.nativeDotRate,id);
  }
});

test('正常自动命中、保存读取与离线结算共享主技能逐级附加效用',()=>{
  for (const id of ['poison','fireball','soul-drain']) {
    const state = character(id,20,['added-cold','added-lightning','added-chaos']);
    const stats = getStats(state);
    state.playerHp = stats.maxHp;
    state.barrier = stats.barrierMax;
    state.mana = stats.manaCap;
    assert.ok(perform(state,'toggle').ok);
    advanceGame(state,.25);
    state.enemy.hp = state.enemy.maxHp = 1e9;
    state.enemy.damage = 0;
    state.enemy.interval = 10;
    const main=Object.values(state.gemInstances).find(instance=>instance.definitionId===id
      &&Object.values(state.equipment).some(item=>item?.sockets?.gemIds.includes(instance.id)));
    gemRuntimeFor(state,main.id).actionTimer = stats.interval;
    const online = reload(state),offline = reload(state);
    advanceGame(online,30);
    claimOffline(offline,30);
    assert.ok(online.actionCount>1,id);
    assert.ok(online.enemy.directDamage>0,id);
    for (const field of ['enemy','mana','seed','actionCount','lastHit','elapsed']) assert.deepEqual(offline[field],online[field],id+' '+field);
    assert.deepEqual(getStats(reload(online)),getStats(online));
  }
});
