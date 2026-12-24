import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {newAllies} from '../src/combat/allies.mjs';
import {allyText,allyView} from '../src/ui/ally-view.mjs';

function approachingParty(){
  return {elapsed:0,allies:{...newAllies(),mode:'pack',units:[
    {hp:100,maxHp:100,timer:.25,travel:.5},
    {hp:100,maxHp:100,timer:.5,travel:.25},
  ]}};
}

test('随从出手倒计时包含当前移速下的剩余接敌与行动用时',()=>{
  const state=approachingParty();
  const stats={minionMovementSpeed:.3,minionAttackSpeed:.2,minionCastSpeed:.25};
  const text=allyText(state,stats);
  assert.match(text,/战士侍从.*1.01 秒后攻击 · 接敌 0.39 秒/);
  assert.match(text,/法师侍从.*0.6 秒后施法 · 接敌 0.2 秒/);
  assert.match(allyView(state,{pack:true},stats),/基础行走用时为战士 0.5 秒、法师 0.25 秒/);
});

test('零移动速度显示接敌暂停，抵达后的随从继续显示正常行动时钟',()=>{
  const state=approachingParty();
  const stats={minionMovementSpeed:-1};
  assert.match(allyText(state,stats),/战士侍从.*接敌暂停 · 移动速度为 0/);
  assert.doesNotMatch(allyText(state,stats),/Infinity|NaN/);
  state.allies.units[0].travel=0;
  assert.match(allyText(state,stats),/战士侍从.*0.75 秒后攻击/);
});

test('随从视图未提供可选属性修正时使用基础接敌速度',()=>{
  const text=allyText(approachingParty());
  assert.match(text,/战士侍从.*1.25 秒后攻击 · 接敌 0.5 秒/);
  assert.doesNotMatch(text,/Infinity|NaN/);
});

test('装备继承型召唤物状态列出被复制的装备名称',()=>{
  const state={elapsed:0,allies:{...newAllies(),mode:'minion',units:[{
    hp:100,maxHp:100,interval:1,actionSpeed:1,damageScale:1,
    equipmentSnapshot:{items:[
      {slot:'weapon',baseName:'铜锻军刀'},
      {slot:'body',baseName:'简易长袍'},
    ]},
  }]}};
  assert.match(allyText(state),/装备 铜锻军刀、简易长袍/);
});

test('圣堂光环显示召唤物实际获得的效果与暂未结算原因',()=>{
  const state={elapsed:0,allies:{...newAllies(),mode:'minion',units:[
    {id:1,kind:'zombie',hp:100,maxHp:100,interval:1,actionSpeed:1,damageScale:1,divineSentinelAura:'physical-as-fire'},
    {id:2,kind:'zombie',hp:100,maxHp:100,interval:1,actionSpeed:1,damageScale:1,divineSentinelAura:'mana-regen'},
  ]}};
  const text=allyText(state);
  assert.match(text,/圣堂光环 · 物理伤害的 15% 额外获得火焰/);
  assert.match(text,/圣堂光环 · 魔力回复 30%（召唤物没有魔力消耗）/);
});

test('只在 Offering 生效时显示名称和剩余时间',()=>{
  const state={elapsed:6,skillId:'raise-zombie',allies:{...newAllies(),mode:'minion',sourceSkillId:'raise-zombie',
    offering:{skillId:'flesh-offering',startedAt:1,expiresAt:7.25},units:[]}};
  assert.match(allyText(state),/血肉祭献生效中 · 剩余 1.25 秒/);
  state.elapsed=7.25;
  assert.doesNotMatch(allyText(state),/血肉祭献生效中/);
});

test('显示最近 Dark Bargain 与 Bodyswap 的自动目标和可识别献祭单位',()=>{
  const state={elapsed:4,skillId:'raise-zombie',allies:{...newAllies(),mode:'minion',sourceSkillId:'raise-zombie',units:[
    {id:17,kind:'skeleton-warrior',hp:100,maxHp:100,interval:1,actionSpeed:1,damageScale:1},
  ],lastAutoAction:{skillId:'dark-pact',at:3,target:'skeleton-chain',consumedUnitId:17}}};
  assert.match(allyText(state),/最近自动施放 · 黑暗交易 · 骷髅连锁 · 献祭骷髅战士/);
  state.allies.units=[];
  state.allies.lastAutoAction={skillId:'bodyswap-sacrifice',at:3,target:'minion',consumedUnitId:18};
  assert.match(allyText(state),/最近自动施放 · 祭献之尸术 · 献祭召唤物 · 单位 #18/);
});

test('召唤状态准确显示远程武器与守卫装备要求',()=>{
  const state={elapsed:0,skillId:'animate-weapon-ranged-arms',equipment:{weapon:{id:'sword',weaponType:'sword',base:{}},helmet:null},
    allies:{...newAllies(),mode:'minion',sourceSkillId:'animate-weapon-ranged-arms'}};
  assert.match(allyText(state,{gemLayout:{mainActive:true}}),/等待触发条件 · 弓或魔杖/);
  state.equipment.weapon.weaponType='bow';
  assert.doesNotMatch(allyText(state,{gemLayout:{mainActive:true}}),/等待触发条件 · 弓或魔杖/);

  state.skillId='animate-guardian';state.allies.sourceSkillId='animate-guardian';
  state.equipment={weapon:{id:'bow',weaponType:'bow',base:{}},helmet:null,body:null,gloves:null,boots:null,belt:null,amulet:null,ring1:null,ring2:null,offhand:null};
  assert.match(allyText(state,{gemLayout:{mainActive:true}}),/等待触发条件 · 可幻化装备/);
  const game=createGame('scion',8278);
  const helmetBase=ITEM_BASES.find(item=>item.english==='Iron Hat');
  state.equipment.helmet=applyBase(generateItem(game,1,'normal','helmet'),helmetBase,()=>0);
  assert.doesNotMatch(allyText(state,{gemLayout:{mainActive:true}}),/等待触发条件 · 可幻化装备/);
});

test('瓦尔骷髅未满灵魂时显示自动使用普通骷髅',()=>{
  const state={elapsed:0,skillId:'vaal-summon-skeletons',equipment:{weapon:{id:'wand',weaponType:'wand',base:{}}},
    allies:{...newAllies(),mode:'minion',sourceSkillId:'vaal-summon-skeletons'}};
  assert.match(allyText(state,{gemLayout:{mainActive:true}}),/普通骷髅自动召唤 · 瓦尔灵魂 0\/50/);
});

test('其他瓦尔生成与升级技能显示灵魂不足时正在使用的基础技能',()=>{
  const stats={gemLayout:{mainActive:true}};
  const state={elapsed:0,skillId:'vaal-animate-weapon',equipment:{weapon:{id:'wand',weaponType:'wand',base:{}}},
    allies:{...newAllies(),mode:'minion',sourceSkillId:'vaal-animate-weapon'}};
  assert.match(allyText(state,stats),/基础技能「幻化武器」自动召唤 · 瓦尔灵魂 0\/50/);
  assert.doesNotMatch(allyText(state,stats),/等待触发条件/);

  state.allies.soulCharges=50;
  state.allies.soulReadyAt=10;
  state.elapsed=5;
  assert.match(allyText(state,stats),/基础技能「幻化武器」自动召唤 · 瓦尔灵魂 50\/50 · 灵魂冷却 5 秒/);

  state.skillId='vaal-domination';
  state.allies.sourceSkillId='vaal-domination';
  state.allies.soulCharges=0;
  state.allies.soulReadyAt=0;
  const dominationText=allyText(state,stats);
  assert.match(dominationText,/基础技能「霸气之击」自动攻击 · 带减益敌人阵亡时召唤支配哨兵 · 瓦尔灵魂 0\/30/);
  assert.doesNotMatch(dominationText,/等待触发条件|等待补召/);

  state.skillId='vaal-absolution';
  state.allies.sourceSkillId='vaal-absolution';
  assert.match(allyText(state,stats),/基础技能「赦罪」自动攻击 · 带减益敌人阵亡时召唤赦罪哨兵 · 瓦尔灵魂 0\/40/);
  assert.doesNotMatch(allyText(state,stats),/等待触发条件|等待补召/);
});
