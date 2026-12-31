import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {advanceGame,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {SKILLS,canSupport} from '../src/skills/skill-data.mjs';
import {socketInfo} from '../src/items/sockets.mjs';
import {gemTileTip} from '../src/ui/skill-tiles.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';

const actionIds=['flesh-offering','bone-offering','spirit-offering','dark-pact','bodyswap-sacrifice'];
const expected={
  'flesh-offering':{effect:'FleshOffering',name:'Flesh Offering',unlockLevel:12,attrs:{strength:0,dexterity:0,intelligence:33}},
  'bone-offering':{effect:'BoneOffering',name:'Bone Offering',unlockLevel:12,attrs:{strength:0,dexterity:0,intelligence:33}},
  'spirit-offering':{effect:'SpiritOffering',name:'Spirit Offering',unlockLevel:12,attrs:{strength:0,dexterity:0,intelligence:33}},
  'dark-pact':{effect:'DarkPact',name:'Dark Bargain',unlockLevel:28,attrs:{strength:0,dexterity:0,intelligence:67}},
  'bodyswap-sacrifice':{effect:'BodyswapAltX',name:'Bodyswap of Sacrifice',unlockLevel:10,attrs:{strength:0,dexterity:0,intelligence:18}},
};
const skillsById=new Map(SKILLS.map(skill=>[skill.id,skill]));
const sourceText=path=>readFileSync(new URL('../PathOfBuilding-dev/src/Data/'+path,import.meta.url),'utf8').replaceAll('\r\n','\n');
const luaBlocks=(source,pattern)=>new Map([...source.matchAll(pattern)].map(match=>[match[1],match[2]]));
const pobSourcePresent=['Skills/act_int.lua','Gems.lua']
  .every(path=>existsSync(new URL('../PathOfBuilding-dev/src/Data/'+path,import.meta.url)));
const skillBlocks=pobSourcePresent
  ?luaBlocks(sourceText('Skills/act_int.lua'),/^skills\["(\w+)"\] = \{\n([\s\S]*?)\n\}/gm):new Map();
const gemBlocks=pobSourcePresent
  ?luaBlocks(sourceText('Gems.lua'),/^\t\["([^"]+)"\] = \{\n([\s\S]*?)\n\t\},/gm):new Map();
const STEP=.25;
const HIGH_ENEMY_HP=1e9;

test('可选技能说明均已本地化为简体中文',()=>{
  const untranslated=SKILLS.filter(skill=>/[A-Za-z]{3,}/.test(skill.description)).map(skill=>skill.id);
  assert.deepEqual(untranslated,[]);
  assert.ok(SKILLS.every(skill=>!skill.description.includes('放置逻辑')));
  assert.match(skillsById.get('dominating-blow').description,/继承敌人的稀有度、前缀和后缀词缀/);
  const lockedSkill=skillsById.get('dominating-blow');
  const tooltip=gemTileTip(createGame('witch',17),lockedSkill,'skill');
  assert.match(tooltip,/plate-requirements">需求：<span class="req-unmet">等级 28<\/span>/);
  assert.doesNotMatch(tooltip,/当前不可用|角色 Lv\.\d+ 解锁/);
});

function advanceUntil(state,predicate,message,seconds=30){
  const deadline=state.elapsed+seconds;
  while(!predicate(state)&&state.elapsed<deadline)advanceGame(state,STEP);
  assert.ok(predicate(state),message);
}

function zombieArmy(seed){
  const state=equipGemAttributes(createGame('witch',seed));
  state.level=100;
  // Corpses only exist with Desecrate socketed (2026-12-31): park it
  // in a third weapon socket, paused, so zombies/offerings have supply.
  state.equipment.weapon.sockets=createSocketLayout(['白','白','白'],[[0,1],[2]]);
  state.gems['summon-zombie'].level=20;
  state.running=true;
  state.autoFlask=false;
  assert.ok(perform(state,'skill',{skillId:'summon-zombie'}).ok);
  const desecrate=createGemInstance(state,'pob-desecrate',{level:20});
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:2,id:desecrate.id}).ok);
  gemRuntimeFor(state,desecrate.id).cooldownRemaining=10000;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,STEP);
  assert.ok(state.enemy);
  Object.assign(state.enemy,{hp:HIGH_ENEMY_HP,maxHp:HIGH_ENEMY_HP,damage:0,interval:10});
  advanceUntil(state,current=>current.allies.units.some(unit=>unit.kind==='zombie'),
    'the normal summon-zombie skill should create a zombie');
  assert.ok(perform(state,'support',{id:'minion-damage'}).ok);
  assert.ok(socketInfo(state,getStats(state)).active.includes('minion-damage'));
  return state;
}

function produceCorpse(state){
  const produced=state.allies.corpsesProduced;
  if(!state.enemy)advanceGame(state,STEP);
  Object.assign(state.enemy,{hp:1,maxHp:1,damage:0,interval:10});
  advanceUntil(state,current=>current.allies.corpsesProduced>produced,
    'a regular idle kill should produce a corpse',10);
  if(!state.enemy)advanceGame(state,STEP);
  if(state.enemy)Object.assign(state.enemy,{hp:HIGH_ENEMY_HP,maxHp:HIGH_ENEMY_HP,damage:0,interval:10});
}

function selectAction(state,id,{minionDamageActive=false}={}){
  state.gems[id].level=20;
  assert.ok(perform(state,'skill',{skillId:id}).ok);
  assert.equal(state.skillId,id);
  assert.equal(socketInfo(state,getStats(state)).mainActive,true);
  assert.equal(socketInfo(state,getStats(state)).active.includes('minion-damage'),minionDamageActive);
}

function waitForAction(state,id){
  const previous=state.allies.lastAutoAction?.at??-1;
  advanceUntil(state,current=>current.allies.lastAutoAction?.skillId===id&&
    current.allies.lastAutoAction.at>previous,id+' should resolve through the idle action loop',15);
}

function saveAndRestoreSkill(state,id,expectedSupports=[]){
  const restored=deserializeGame(serializeGame(state));
  assert.equal(restored.skillId,id);
  assert.deepEqual(restored.supports,expectedSupports);
  assert.deepEqual(socketInfo(restored,getStats(restored)).active,expectedSupports);
  return restored;
}

test('五个非召唤主动宝石进入主技能目录并保留自动使用元数据',()=>{
  for(const id of actionIds){
    const skill=skillsById.get(id),source=expected[id],levelData=GEM_LEVEL_DATA[id];
    assert.ok(skill,id);
    assert.ok(levelData,id+' level data');
    assert.equal(skill.pob.effect,source.effect);
    assert.equal(skill.pob.name,source.name);
    assert.equal(skill.unlockLevel,source.unlockLevel);
    assert.equal(skill.effects.automaticUse.mode,'idle-main-skill');
    assert.ok(skill.effects.automaticUse.kind);
    assert.ok(skill.tags.includes('法术'));
    assert.ok(skill.tags.includes('召唤'));
    assert.ok(canSupport({id:'minion-damage',tags:['召唤']},skill),id+' links through the minion tag');
    assert.equal(levelData.requirements[0],source.unlockLevel);
    assert.deepEqual(levelData.attributeRequirements[0],source.attrs);
  }
});

test('PoB 逐级费用、需求、技能数值、常量、标签与来源对应',
  {skip:!pobSourcePresent&&'local PathOfBuilding-dev source snapshot not present'},()=>{
  for(const id of actionIds){
    const skill=skillsById.get(id),levelData=GEM_LEVEL_DATA[id],pob=skill.pob;
    const gem=gemBlocks.get(pob.gemMetadataId),block=skillBlocks.get(pob.effect);
    assert.ok(gem,pob.gemMetadataId);
    assert.ok(block,pob.effect);
    assert.equal(levelData.effect,pob.effect);
    assert.equal(levelData.source,'Skills/act_int.lua');
    assert.equal(gem.match(/\bgrantedEffectId = "(\w+)"/)?.[1],pob.effect);
    assert.equal(gem.match(/\bname = "([^"]+)"/)?.[1],pob.name);
    assert.equal(block.match(/\bname = "([^"]+)"/)?.[1],pob.name);
    assert.equal(levelData.naturalMaxLevel??20,20,id+' PoB natural level cap');
    const rawGemTags=gem.match(/\btags = \{([\s\S]*?)\n\s*\}/)?.[1]||'';
    const gemTags=[...rawGemTags.matchAll(/(\w+)\s*=\s*true/g)].map(match=>match[1]);
    assert.deepEqual(pob.gemTags,gemTags,id+' PoB gem tags');
    assert.deepEqual(levelData.tags,gemTags,id+' generated gem tags');
    const rawSkillTypes=block.match(/\bskillTypes = \{([^}]*)\}/)?.[1]||'';
    const skillTypes=[...rawSkillTypes.matchAll(/SkillType\.(\w+)\]\s*=\s*true/g)].map(match=>match[1]);
    assert.deepEqual(pob.skillTypes,skillTypes,id+' PoB skill types');
    assert.deepEqual(levelData.actionData.skillTypes,skillTypes,id+' generated skill types');
    const castTime=Number(block.match(/\bcastTime = ([\d.]+)/)?.[1]);
    assert.equal(skill.interval,castTime,id+' automatic use interval');
    assert.equal(levelData.actionData.castTime,castTime,id+' generated cast time');
    const rows=[...block.matchAll(/^\s*\[(\d+)\] = \{ ([^\r\n]*?)levelRequirement = (\d+),([^\r\n]*)/gm)];
    assert.equal(rows.length,levelData.cap,id+' PoB level rows');
    assert.deepEqual(levelData.requirements,rows.map(row=>Number(row[3])),id+' level requirements');
    const attributeKeys={Str:'strength',Dex:'dexterity',Int:'intelligence'};
    const sourceAttributes=Object.fromEntries(Object.entries(attributeKeys).map(([key,name])=>{
      const value=Number(gem.match(new RegExp('\\breq'+key+' = (\\d+)'))?.[1]);
      assert.ok(Number.isFinite(value),id+' source '+key+' requirement');
      return [name,value];
    }));
    const expectedAttributeRows=rows.map(row=>{
      const requirement=Number(row[3]);
      return Object.fromEntries(Object.entries(sourceAttributes).map(([key,value])=>{
        const amount=value?Math.round((20+(requirement-3)*3)*(value/100)**.9*.7):0;
        return [key,amount<14?0:amount];
      }));
    });
    assert.deepEqual(levelData.attributeRequirements,expectedAttributeRows,id+' PoB attribute requirements');
    assert.equal(levelData.actionData.valuesByLevel.length,levelData.cap,id+' raw values by level');
    assert.equal(levelData.actionData.statValuesByLevel.length,levelData.cap,id+' named stat values by level');
    assert.equal(levelData.actionData.statInterpolationByLevel.length,levelData.cap,id+' interpolation by level');
    const rawValues=rows.map(row=>row[2].split(', ').filter(value=>value&&!value.includes('=')).map(Number));
    assert.deepEqual(levelData.actionData.valuesByLevel,rawValues,id+' PoB level values');
    const rawStats=[...block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)?.[1]?.matchAll(/"([^"]+)"/g)??[]].map(match=>match[1]);
    assert.deepEqual(levelData.actionData.stats,rawStats,id+' PoB stat names');
    const statValues=rawValues.map(values=>Object.fromEntries(rawStats.slice(0,values.length).map((stat,index)=>[stat,values[index]])));
    assert.deepEqual(levelData.actionData.statValuesByLevel,statValues,id+' named values by level');
    const interpolations=rows.map(row=>{
      const values=row[4].match(/\bstatInterpolation = \{([^}]*)\}/)?.[1]||'';
      return [...values.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(match=>Number(match[0]));
    });
    assert.deepEqual(levelData.actionData.statInterpolationByLevel,interpolations,id+' interpolation by level');
    const manaCosts=rows.map(row=>Number(row[4].match(/\bMana = ([\d.]+)/)?.[1]||0));
    assert.deepEqual(levelData.manaCosts,manaCosts,id+' mana costs');
    const constants=block.match(/\bconstantStats = \{([\s\S]*?)\n\t\},/)?.[1]||'';
    const constantStats=Object.fromEntries([...constants.matchAll(/\{ "([^"]+)", ([+-]?[\d.]+) \}/g)].map(match=>[match[1],Number(match[2])]));
    if(Object.keys(constantStats).length)assert.deepEqual(levelData.constantStats,constantStats,id+' PoB constants');
  }
});

test('正常召唤僵尸后依次自动施放祭献与牺牲技能，并按技能资格激活辅助',()=>{
  let state=zombieArmy(9100);
  assert.ok(state.allies.units.some(unit=>unit.kind==='zombie'));
  assert.deepEqual(state.supports,['minion-damage']);
  state=saveAndRestoreSkill(state,'summon-zombie',['minion-damage']);

  for(const [id,statField,offeringField] of [
    ['flesh-offering','minionAttackSpeed','attackSpeedPct'],
    ['bone-offering','minionBlock','blockChancePct'],
    ['spirit-offering','minionCritChancePct','criticalStrikeChancePct'],
  ]){
    if(state.allies.corpses<1)produceCorpse(state);
    const consumedBefore=state.allies.corpsesConsumed,corpsesBefore=state.allies.corpses,producedBefore=state.allies.corpsesProduced;
    selectAction(state,id);
    state.mana=getStats(state).manaCap;
    waitForAction(state,id);
    assert.equal(state.allies.corpses,5,id+' Desecrate floor replenishes');
    // Zombie resummoning during the wait also produces/consumes corpses;
    // the Desecrate pool supplies any shortfall, so consumption may
    // exceed the produced-minus-remaining balance.
    const consumedDelta=state.allies.corpsesConsumed-consumedBefore;
    const balanced=corpsesBefore+(state.allies.corpsesProduced-producedBefore)-state.allies.corpses;
    assert.ok(consumedDelta>=balanced,
      id+' updates corpse accounting: delta='+consumedDelta+' balanced='+balanced);
    assert.equal(state.allies.offering.corpseCount,state.allies.lastAutoAction.corpsesConsumed,
      id+' records the corpses it consumed');
    assert.equal(state.allies.offering.skillId,id);
    assert.ok(state.allies.offering[offeringField]>0,id+' records its real PoB buff');
    assert.ok(getStats(state)[statField]>0,id+' applies the offering to the minion combat stats');
    state=saveAndRestoreSkill(state,id);
  }

  const zombieIds=()=>state.allies.units.filter(unit=>unit.kind==='zombie').map(unit=>unit.id);
  const zombiesBefore=zombieIds();
  const playerLifeBefore=state.playerHp,enemyLifeBefore=state.enemy.hp;
  selectAction(state,'dark-pact');
  state.mana=getStats(state).manaCap;
  waitForAction(state,'dark-pact');
  assert.equal(state.allies.lastAutoAction.target,'player','a zombie army does not substitute for a skeleton target');
  assert.equal(state.allies.lastAutoAction.fallback,'player-life');
  assert.ok(state.allies.lastAutoAction.damage>0);
  assert.ok(state.playerHp<playerLifeBefore);
  assert.ok(state.enemy.hp<enemyLifeBefore);
  assert.deepEqual(zombieIds(),zombiesBefore);
  state=saveAndRestoreSkill(state,'dark-pact');

  // bodyswap-sacrifice is user-deferred (unavailable) even though its
  // catalog metadata above stays registered; its runtime case was removed.
});
