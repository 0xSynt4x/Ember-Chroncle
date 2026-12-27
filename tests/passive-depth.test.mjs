import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES,CLASS_START_NODES} from '../src/core/talent-tree.mjs';
import {createGame,perform,getStats,serializeGame,deserializeGame,flaskFraction,generateItem,advanceGame} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

test('主树各区域的天赋可按源编号区分，数值和条件属性均可解析',()=>{
  const passives=TREE_NODES.filter(n=>n.kind!=='start'&&!n.isJewelSocket);
  assert.equal(new Set(passives.map(n=>n.pobId)).size,1720); // 3.19 tree
  assert.deepEqual(new Set(passives.map(n=>n.branch)),new Set(Object.keys(CLASS_START_NODES)));
  for(const n of passives){
    assert.ok(n.name&&n.pobName&&n.description,n.id);
    assert.doesNotMatch(n.description,/undefined|NaN/);
    assert.ok(Object.keys(n.stats).length||n.conditions?.length||n.effect||n.passiveEffects?.length||n.unsupported?.length,n.id);
    for(const stats of [n.stats,...(n.conditions||[]).map(c=>c.stats)]){
      assert.ok(Object.values(stats).every(Number.isFinite),n.id);
    }
  }
});
test('every passive can be reached, evaluated and saved',()=>{
  const s=createGame('witch',91);s.level=80;
  for(const n of TREE_NODES){
    // Other classes' starts are never traversed/allocated (3.19 rules).
    if(n.kind==='start')continue;
    const copy=structuredClone(s);assert.ok(perform(copy,'allocate-path',{nodeId:n.id}).ok,n.id);
    const actual=getStats(copy);
    for(const key of Object.keys(n.stats))assert.ok(Number.isFinite(actual[key]),`${n.id} ${key}`);
    assert.ok(Object.values(actual).filter(v=>typeof v==='number').every(Number.isFinite));
    assert.deepEqual(deserializeGame(serializeGame(copy)).allocated,copy.allocated);
  }
});
test('specialized damage only benefits compatible skills and flasks heal more',()=>{
  // typedDamage follows the socketed main gem, so socket each skill for
  // real instead of overriding the legacy skillId field.
  const weaponType={split:'bow',cleave:'axe',fireball:'wand',frost:'wand',summon:'wand'};
  const withSkill=skillId=>{
    const state=createGame('scion',91);state.level=80;equipGemAttributes(state);
    const weapon=generateItem(state,1,'normal','weapon',weaponType[skillId]);
    weapon.sockets=socketLayoutWithMainLink(['白']);state.inventory.push(weapon);
    const equipped=perform(state,'equip',{id:weapon.id,slot:'weapon'});assert.ok(equipped.ok,skillId+' '+equipped.message);
    const instance=createGemInstance(state,skillId,{level:20});
    const socketed=perform(state,'gem-socket',{slot:'weapon',index:0,id:instance.id});assert.ok(socketed.ok,skillId+' '+socketed.message);
    return state;
  };
  for(const [node,match,other] of [['pob-39773','split','cleave'],['pob-30251','cleave','split'],['pob-1201','split','fireball'],['pob-885','fireball','frost']]){
    const compare=skillId=>{
      const state=withSkill(skillId);
      return getStats({...state,allocated:[...state.allocated,node]}).typedDamage-getStats(state).typedDamage;
    };
    assert.ok(compare(match)>0,node);assert.equal(compare(other),0,node);
  }
  // Minion Damage feeds the minion channel: summon damage rises, but it
  // must not inflate a non-minion skill's typed damage.
  for(const skillId of ['summon','fireball']){
    const state=withSkill(skillId);
    const plain=getStats(state);
    const boosted=getStats({...state,allocated:[...state.allocated,'pob-60554']});
    assert.ok(Math.abs(boosted.minionPct-plain.minionPct-.15)<1e-9,skillId);
    if(skillId==='summon')assert.ok(boosted.typedDamage>plain.typedDamage,skillId);
    else assert.equal(boosted.typedDamage,plain.typedDamage,skillId);
  }
  const s=createGame('scion',91);s.level=40;
  const baseline=flaskFraction(s);assert.ok(perform(s,'allocate-path',{nodeId:'pob-18402'}).ok);
  assert.ok(flaskFraction(s)>baseline);
  s.playerHp=1;assert.ok(perform(s,'flask').ok);assert.ok(s.flaskHealing>0);s.running=true;advanceGame(s,3);assert.ok(s.playerHp>1+flaskFraction(s)*getStats(s).maxHp*.9);
});
test('a granted full reset can be used once across saves',()=>{
  const initial=createGame('duelist',1);initial.level=40;
  assert.ok(perform(initial,'allocate-path',{nodeId:'pob-34009'}).ok);
  initial.passiveRebuild=true;
  const restored=deserializeGame(serializeGame(initial));assert.equal(restored.passiveRebuild,true);
  const before=restored.currency.regret;assert.ok(perform(restored,'refund').ok);assert.equal(restored.currency.regret,before);assert.equal(restored.passiveRebuild,false);
  assert.ok(perform(restored,'allocate-path',{nodeId:'pob-34009'}).ok);
  assert.equal(perform(deserializeGame(serializeGame(restored)),'refund').ok,false);
});
