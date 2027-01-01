import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,generateItem,getStats,perform,advanceGame,serializeGame,deserializeGame}
  from '../src/core/engine.mjs';
import {gemLevelRow,gemSourceValue} from '../src/skills/gem-source.mjs';
import {TRIGGER_SUPPORTS,totemActorLevel,totemSupportDamageMore,
  multipleTotemsDamageMore,focusedBallistaMods,earthbreakerMods}
  from '../src/skills/trigger-totem-rules.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemMemberEffectLevel} from '../src/skills/gem-levels.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-10,
  `${actual} != ${expected}`);
const spellTotem='pob-support-spell-totem';

function loyalLoadout(entries){
  const s=createGame('witch',7319);
  s.level=100;equipGemAttributes(s);
  const body=generateItem(s,100,'unique','body',undefined,'pob/unique/body/Skin of the Loyal');
  body.sockets=createSocketLayout(Array(6).fill('白'),[[0,1,2,3,4,5]]);
  s.equipment.body=body;
  const unsocket=perform(s,'gem-unsocket',{slot:'weapon',index:0});
  assert.ok(unsocket.ok,unsocket.message);
  const gems=entries.map(([id,level])=>createGemInstance(s,id,{level}));
  for(const [index,gem] of gems.entries()){
    const result=perform(s,'gem-socket',{slot:'body',index,id:gem.id});
    assert.ok(result.ok,result.message);
  }
  return {s,body,gems};
}

// Pinned to PoB v2.21.1 src/Data/Skills/sup_str.lua (3.19), rather
// than computing expected values from the project's own imported table.
test('图腾辅助读取 1/20/21/25/40 级，装备加级不受训练上限限制',()=>{
  for(const [level,damage,actor,multiple,earthbreaker] of [
    [1,.51,8,.60,.81],[20,.60,70,.79,1],[21,.61,72,.80,1.01],
    [25,.63,80,.84,1.05],[40,.70,100,.99,1.15],
  ]){
    near(totemSupportDamageMore(spellTotem,level),damage);
    assert.equal(totemActorLevel({supportId:spellTotem,supportLevel:level}),actor);
    near(multipleTotemsDamageMore(level),multiple);
    near(earthbreakerMods(level).damageMore,earthbreaker);
  }
});

test('3.19 受伤触发门槛与引导触发间隔继续读取 20 级以后的行',()=>{
  const cwdt=TRIGGER_SUPPORTS['pob-support-cast-when-damage-taken'];
  for(const [level,threshold,requirement] of [[20,3272,70],[21,3580,72],
    [25,5240,80],[40,11490,100]]){
    assert.equal(cwdt.threshold(level),threshold);
    assert.equal(cwdt.threshold(level,20),threshold,'默认品质不降低触发门槛');
    assert.equal(cwdt.maxSpellLevelRequirement(level),requirement);
  }
  near(TRIGGER_SUPPORTS['pob-support-cast-while-channelling'].period(25),.33);
  near(TRIGGER_SUPPORTS['pob-support-cast-while-channelling'].period(40),.28);
  const focused=focusedBallistaMods(25);
  near(focused.attackSpeedMore,1.37);
  near(focused.damageMore,1.12);
  near(focused.placementSpeedPct,.76);
});

test('宝石等级读取只封顶来源行，缺失或非法等级不制造数值',()=>{
  assert.equal(gemLevelRow(spellTotem,99).level,40);
  assert.equal(gemLevelRow(spellTotem,0).level,1);
  assert.equal(gemLevelRow(spellTotem,21.9).level,21);
  assert.equal(gemLevelRow('missing',20),null);
  assert.equal(gemLevelRow(spellTotem,NaN),null);
  assert.equal(gemSourceValue(spellTotem,'missing','row',20),null);
});

test('忠诚之肤的插槽加级同步进入图腾面板、实战生命与新存档',()=>{
  const {s,body,gems:[active,support]}=loyalLoadout([
    ['fireball',20],[spellTotem,20],['pob-support-multiple-totems',20],
  ]);
  const group=equippedGemGroups(s).find(g=>g.itemId===body.id);
  assert.equal(gemMemberEffectLevel(group.supports.find(m=>m.instance.id===support.id),getStats(s)),21);
  near(getStats(s).deploymentDamageFactor,.61*.80);
  s.running=true;s.playerHp=getStats(s).maxHp;s.mana=getStats(s).manaCap;
  advanceGame(s,.25);
  const enemy=structuredClone(s.enemy);
  Object.assign(s.enemy,{hp:1e12,maxHp:1e12,damage:0,monsterMods:[]});
  advanceGame(s,1);
  const totem=s.deployments.instances.find(d=>d.sourceId===active.id);
  assert.ok(totem);
  const stats=getStats(s);
  assert.equal(totem.maxHp,Math.max(1,Math.round(stats.fullLife*.3*1644/6916
    *(1+(stats.totemLifePct||0)))));
  s.enemy=enemy;
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(loaded.deployments.instances.find(d=>d.sourceId===active.id).maxHp,totem.maxHp);
  near(getStats(loaded).deploymentDamageFactor,.61*.80);
});

test('受伤触发在装备加级后允许需求 40 级的法术，未加级时保持封锁',()=>{
  const {s,body,gems:[active,support]}=loyalLoadout([
    ['fireball',11],['pob-support-cast-when-damage-taken',1],
  ]);
  const normal=generateItem(s,100,'normal','body');
  normal.sockets=body.sockets;s.equipment.body=normal;
  s.running=true;s.playerHp=getStats(s).maxHp;s.mana=getStats(s).manaCap;
  advanceGame(s,.25);
  Object.assign(s.enemy,{hp:1e12,maxHp:1e12,damage:10,interval:.25,
    accuracy:1e9,monsterMods:[]});
  const takeHits=()=>{
    s.triggerAccum={[support.id]:4000};
    for(let i=0;i<8;i++){
      s.playerHp=getStats(s).maxHp;s.mana=getStats(s).manaCap;
      advanceGame(s,.25);
    }
  };
  takeHits();
  assert.equal(s.triggerReadyAt?.[active.id]??0,0,'1 级辅助上限为需求 38 级');
  s.equipment.body=body;
  takeHits();
  assert.ok(s.triggerReadyAt?.[active.id]>0,'2 级辅助上限提升到需求 40 级');
  assert.ok(s.enemy.hp<1e12,'实际触发法术并造成伤害');
});
