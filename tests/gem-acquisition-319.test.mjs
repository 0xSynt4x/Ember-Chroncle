import test from 'node:test';
import assert from 'node:assert/strict';
import {SKILLS,SUPPORTS} from '../src/skills/skill-data.mjs';
import {isGemAcquireable,createGemInstance} from '../src/skills/gem-instances.mjs';
import {gem319Rows} from '../tools/gem-319-audit.mjs';
import {shopCatalog} from '../src/items/shop.mjs';
import {advanceGame,createGame,getStats,perform} from '../src/core/engine.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {gemManaCost,gemSupportManaMultiplier} from '../src/skills/gem-levels.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const acquisition=[...SKILLS,...SUPPORTS].filter(gem=>isGemAcquireable(gem.id));

test('3.19 无入口宝石批量接入商店掉落池',()=>{
  assert.equal(gem319Rows.length,495,'original 3.19 physical gems');
  assert.equal(acquisition.length,429);
  const poolIds=new Set(acquisition.map(gem=>gem.id));
  // The audit also records supported aliases; only canonical pool entries
  // count as physical gems available through the acquisition catalog.
  assert.deepEqual(acquisition.map(gem=>gem.id).sort(),
    gem319Rows.filter(row=>row.inBoundary)
      .flatMap(row=>row.acquisitionIds.filter(id=>poolIds.has(id))).sort(),
    'each acquired definition maps to an original in-boundary gem');
  for(const row of gem319Rows){
    assert.equal(row.acquisitionIds.length>0,row.inBoundary,row.name+' acquisition boundary');
    assert.equal(row.acquisitionIds.filter(id=>poolIds.has(id)).length,
      row.inBoundary?1:0,row.name+' has one canonical acquisition entry');
  }
  const ids=new Set(acquisition.map(gem=>gem.id));
  for(const id of ['pob-contagion','pob-anger','pob-hatred','pob-blade-flurry',
    'pob-ground-slam','pob-righteous-fire','pob-lightning-arrow','pob-earthquake',
    'pob-toxic-rain','pob-galvanic-field','pob-lightning-conduit','pob-herald-of-ash',
    'mechanic-curse-chains','mechanic-curse-frailty','pob-enduring-cry','pob-immortal-call']){
    assert.ok(ids.has(id),id+' in acquisition pool');
  }
  for(const id of ['pob-mana-infused-staff','pob-bladefall-alt-z','pob-crushing-fist',
    'pob-swordstorm','pob-glacial-shield-swipe','holy-strike']){
    assert.ok(!SKILLS.some(gem=>gem.id===id),id+' stays out');
  }
  // Hybrid active+support gems listed once, through SUPPORTS.
  const definitionIds=[...SKILLS,...SUPPORTS].map(gem=>gem.id);
  assert.equal(definitionIds.length,new Set(definitionIds).size,'no duplicate pool ids');
});

test('位移技能继续封获取，保留旋风斩例外',()=>{
  for(const name of ['Blink Arrow','Mirror Arrow','Flame Dash','Leap Slam','Whirling Blades']){
    const source=gem319Rows.find(row=>row.name===name);
    assert.ok(source,name+' exists in 3.19');
    assert.equal(source.inBoundary,false,name+' outside acquisition boundary');
    assert.deepEqual(source.acquisitionIds,[],name+' stays sealed');
  }
  const cyclone=gem319Rows.find(row=>row.name==='Cyclone');
  assert.equal(cyclone.inBoundary,true);
  assert.ok(cyclone.acquisitionIds.includes('cyclone'));
});

test('弹幕主动与弹幕辅助分别映射到原版来源',()=>{
  const rows=gem319Rows.filter(row=>row.name==='Barrage');
  assert.equal(rows.length,2);
  assert.deepEqual(rows.find(row=>!row.support).acquisitionIds,['pob-barrage']);
  assert.deepEqual(rows.find(row=>row.support).acquisitionIds,['pob-support-barrage']);
  assert.equal(new Set(rows.map(row=>row.key)).size,2);
  // PoB v2.21.1 Skills/sup_dex.lua: these values differ from the newer
  // source and guard against matching the support to the active skill.
  const data=GEM_LEVEL_DATA['pob-support-barrage'];
  assert.equal(data.sourceSkillDefinition.support,true);
  for(const [level,less] of [[1,-68],[20,-62]]){
    assert.equal(data.levelRows[level-1].statValues['support_barrage_damage_+%_final'],less);
    assert.equal(gemSupportManaMultiplier('pob-support-barrage',level),1.5);
  }
});

test('旋风斩例外可获取，按等级表支付费用并持续攻击',()=>{
  const state=createGame('warrior',319);
  state.level=100;
  equipGemAttributes(state);
  state.equipment.weapon.sockets=createSocketLayout(['白'],[[0]]);
  const instance=createGemInstance(state,'cyclone');
  assert.ok(perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id}).ok);
  assert.ok(perform(state,'skill',{skillId:'cyclone'}).ok);
  state.running=true;
  state.autoFlask=false;
  state.playerHp=getStats(state).maxHp;
  state.mana=getStats(state).manaCap;
  advanceGame(state,.25);
  Object.assign(state.enemy,{hp:1e9,maxHp:1e9,damage:0,interval:10,evasion:0,monsterMods:[]});
  const runtime=gemRuntimeFor(state,instance.id);
  runtime.actionTimer=100;
  state.mana=50;
  const blocked=structuredClone(state);
  blocked.gemRuntime[instance.id].cooldownRemaining=100;
  const casts=runtime.castCount;
  advanceGame(state,.25);
  advanceGame(blocked,.25);
  const sourceCost=GEM_LEVEL_DATA.cyclone.sourceLevelRows[0].sourceFields.cost.Mana;
  assert.equal(sourceCost,2);
  assert.equal(gemManaCost('cyclone',1),sourceCost);
  assert.equal(getStats(state).manaCost,sourceCost);
  assert.equal(runtime.castCount-casts,1);
  assert.equal(blocked.enemy.hp,1e9,'cooldown control cannot attack');
  assert.ok(state.enemy.hp<blocked.enemy.hp,'the paid action lands one hit');
  const manaOnHit=getStats(state).manaPerHit;
  assert.ok(Math.abs(blocked.mana-state.mana-(sourceCost-manaOnHit))<1e-8,
    'one channel action pays source cost and receives normal mana on hit');
  const hp=state.enemy.hp;
  advanceGame(state,3);
  assert.ok(runtime.castCount>casts+1,'channel performs repeated attacks');
  assert.ok(state.enemy.hp<hp,'repeated attacks damage the encounter');
  assert.equal(state.channelSkillId,'cyclone');
  assert.ok(state.channelSeconds>1);
});

test('批量接入宝石中文名描述与商店口径',()=>{
  const names=SKILLS.map(gem=>gem.name);
  assert.equal(names.length,new Set(names).size,'active names unique');
  for(const gem of SKILLS){
    assert.ok(!/[A-Za-z]{3}/.test(gem.name),gem.id+' Chinese name');
    assert.ok(!/[A-Za-z]{3}/.test(gem.description||''),gem.id+' Chinese description');
    assert.ok(Number.isFinite(gem.unlockLevel)&&gem.unlockLevel>=1,gem.id+' unlockLevel');
  }
  const catalog=shopCatalog();
  assert.equal(catalog.length,393);
  assert.ok(catalog.some(entry=>entry.id==='pob-contagion'),'Contagion sold');
  assert.ok(catalog.some(entry=>entry.id==='pob-anger'),'Anger sold');
  assert.ok(!catalog.some(entry=>entry.id==='pob-vaal-blight'),'Vaal drop-only');
  assert.ok(acquisition.some(gem=>gem.id==='pob-vaal-blight'),'Vaal in drop pool');
});

test('批量接入宝石可创建实例',()=>{
  const state={gemInstances:{},sequence:0};
  for(const id of ['pob-contagion','pob-anger','pob-blade-flurry','pob-vaal-blight']){
    const instance=createGemInstance(state,id);
    assert.equal(instance.definitionId,id);
  }
});
