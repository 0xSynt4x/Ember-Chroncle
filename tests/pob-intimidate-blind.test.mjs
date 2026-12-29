import test from 'node:test';
import assert from 'node:assert/strict';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {POB_NODES} from '../src/data/pob-tree-data.mjs';
import {advanceGame,claimOffline,createGame,deserializeGame,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {random} from '../src/core/systems.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {setDeploymentTarget} from '../src/combat/deployment-runtime.mjs';

const PASSIVES=[4940,52423,570,40287,11850,46694,43457,17608];
const nodes=new Map(TREE_NODES.map(node=>[node.pobId,node]));
const sourceNodes=new Map(POB_NODES.map(node=>[node.pobId,node]));

function socketSkill(s,skillId){
  const instance=createGemInstance(s,skillId);
  const result=perform(s,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  assert.ok(result.ok,`${skillId}: ${result.message}`);
  return instance;
}
function mainRuntime(s){
  const active=equippedGemGroups(s).flatMap(group=>group.active)[0];
  assert.ok(active,'combat fixture needs an equipped active gem');
  return gemRuntimeFor(s,active.instance.id);
}

function build(passives=[],{skillId='cleave',classId=skillId==='fireball'?'witch':'duelist',boss=false}={}){
  const s=createGame(classId,41);
  s.level=100;s.zoneId=s.highestZone=s.bosses.length-1;
  const allocated=new Set(s.allocated);
  for(const pobId of passives){
    const node=nodes.get(pobId);assert.ok(node,`missing passive ${pobId}`);
    if(allocated.has(node.id))continue;
    const route=shortestTalentRoute([...allocated],s.classId,node.id);
    assert.ok(route.length,`no route to passive ${pobId}`);
    for(const id of route){
      if(allocated.has(id))continue;
      const result=perform(s,'allocate-path',{nodeId:id});
      assert.ok(result.ok,`${id}: ${result.message}`);
      allocated.add(id);
    }
  }
  socketSkill(s,skillId);
  s.autoFlask=false;s.running=true;
  s.enemy={name:boss?'测试首领':'测试敌人',hp:1e9,maxHp:1e9,damage:0,interval:10,isBoss:boss,
    actions:0,swings:0,ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,frozen:0,
    intimidateUntil:0,blindUntil:0,blindEvasionReduction:0,startedAt:0,directDamage:0,dotDamage:0,cullDamage:0};
  setDeploymentTarget(s.deployments,s.enemy.startedAt);
  s.attackTimer=getStats(s).interval;s.enemyTimer=0;
  return s;
}

function oneAction(source,seed){
  const s=structuredClone(source);s.seed=seed;s.timeRemainder=0;mainRuntime(s).actionTimer=getStats(s).interval;
  delete s.lastHit;advanceGame(s,.25);return s;
}
function findAction(source,predicate,limit=10000){
  for(let seed=1;seed<=limit;seed++){
    const s=oneAction(source,seed);
    if(predicate(s))return s;
  }
  assert.fail(`no matching deterministic combat seed in ${limit} attempts`);
}
function rolls(seed,count){
  const state={seed};return Array.from({length:count},()=>random(state));
}
const reload=s=>deserializeGame(serializeGame(s));

test('八个 PoB 节点映射 Intimidate、Blind、持续时间、效果与条件暴击，并标出准确值限制',()=>{
  const cleaving=sourceNodes.get(4940),blind=sourceNodes.get(52423),dazzling=sourceNodes.get(570);
  assert.deepEqual(cleaving.conditions.find(mod=>mod.stats.intimidateChance),{tags:['攻击'],stats:{intimidateChance:.15}});
  assert.match(cleaving.description,/被威吓的敌人承受攻击伤害提高 10%/);
  assert.deepEqual(blind.conditions,[{tags:['攻击'],stats:{blindChance:.1}}]);
  assert.deepEqual(dazzling.stats,{blindEffectPct:.2});
  assert.equal(dazzling.conditions.find(mod=>mod.stats.blindChance)?.stats.blindChance,.2);
  assert.equal(dazzling.conditions.find(mod=>mod.combat==='enemyBlinded')?.stats.critChancePct,.5);
  assert.equal(sourceNodes.get(40287).conditions.find(mod=>mod.combat==='enemyBlinded')?.stats.critChancePct,.25);
  assert.equal(sourceNodes.get(11850).stats.blindDurationPct,.4);
  for(const id of [46694,43457])assert.equal(sourceNodes.get(id).stats.blindEffectPct,.15);
  assert.equal(sourceNodes.get(17608).stats.blindEffectPct,.4);
  for(const id of PASSIVES){
    assert.equal(sourceNodes.get(id).unsupported,undefined,`PoB #${id}`);
    if(id!==4940)assert.ok(sourceNodes.get(id).limitations?.some(note=>note.includes('敌人命中值降低 20%')),`PoB #${id} limitation`);
  }
});

test('Blind 降低敌人闪避并进入攻击命中率和 Blind 条件暴击，法术命中率保持固定',()=>{
  const all=build(PASSIVES),plainHit=getStats(all).hitChance;
  assert.equal(getStats(all).intimidateChance,.15);
  assert.ok(Math.abs(getStats(all).blindChance-.3)<1e-12);
  assert.equal(getStats(all).blindDurationPct,.4);
  assert.equal(getStats(all).blindEffectPct,.9);
  all.enemy.blindUntil=20;all.enemy.blindEvasionReduction=.38;
  const blinded=getStats(all);
  assert.ok(blinded.hitChance>plainHit);
  assert.equal(blinded.enemyBlindEvasionReduction,.38);
  assert.ok(blinded.passiveCombatChecks.some(check=>check.condition==='enemyBlinded'&&check.active));
  assert.equal(blinded.critChancePct-getStats({...all,enemy:{...all.enemy,blindUntil:0}}).critChancePct,.75);
  const spell=build(PASSIVES,{skillId:'fireball'});
  spell.enemy.blindUntil=20;spell.enemy.blindEvasionReduction=.38;
  assert.equal(getStats(spell).hitChance,1);
  assert.equal(getStats(spell).blindChance,0);
  assert.equal(getStats(spell).intimidateChance,0);
});

test('Blind 状态提高对盲目敌人的实际攻击暴击率',()=>{
  const ordinary=build(),conditioned=build([570,40287]);
  for(const s of [ordinary,conditioned]){s.enemy.blindUntil=10;s.enemy.blindEvasionReduction=.2;}
  const ordinaryStats=getStats(ordinary),conditionedStats=getStats(conditioned);
  assert.ok(conditionedStats.critChance>ordinaryStats.critChance);
  let seed;
  for(let candidate=1;candidate<100000;candidate++){
    const [hit,crit]=rolls(candidate,2);
    if(hit<ordinaryStats.hitChance&&crit>=ordinaryStats.critChance&&crit<conditionedStats.critChance){seed=candidate;break;}
  }
  assert.ok(seed,'find a hit whose critical roll lies between the two chances');
  const normalHit=oneAction(ordinary,seed),blindHit=oneAction(conditioned,seed);
  assert.equal(normalHit.lastHit?.crit,false);
  assert.equal(blindHit.lastHit?.crit,true);
});

test('攻击命中才有机会施加状态；攻击未命中和法术命中都不触发',()=>{
  const armed=build(PASSIVES),hitChance=getStats(armed).hitChance;
  let missSeed;
  for(let candidate=1;candidate<100000;candidate++)if(rolls(candidate,1)[0]>=hitChance){missSeed=candidate;break;}
  assert.ok(missSeed);
  const miss=oneAction(armed,missSeed);
  assert.equal(miss.enemy.hp,1e9);
  assert.equal(miss.enemy.intimidateUntil,0);
  assert.equal(miss.enemy.blindUntil,0);

  const spell=build(PASSIVES,{skillId:'fireball'});
  const hit=oneAction(spell,24);
  assert.ok(hit.lastHit,'the spell hit resolves');
  assert.equal(hit.enemy.intimidateUntil,0);
  assert.equal(hit.enemy.blindUntil,0);
});

test('成功攻击可施加并刷新状态，Blind 持续 5.6 秒、降低闪避 38%，首领不缩短',()=>{
  const normal=build(PASSIVES);
  const proc=findAction(normal,s=>s.lastHit&&s.enemy.intimidateUntil>s.elapsed&&s.enemy.blindUntil>s.elapsed);
  assert.equal(proc.enemy.intimidateUntil,proc.elapsed+4);
  assert.equal(proc.enemy.blindUntil,proc.elapsed+5.6);
  assert.equal(proc.enemy.blindEvasionReduction,.38);

  const refresh=build(PASSIVES);
  refresh.enemy.intimidateUntil=2;refresh.enemy.blindUntil=2;refresh.enemy.blindEvasionReduction=.2;
  const refreshed=findAction(refresh,s=>s.lastHit&&s.enemy.intimidateUntil>2&&s.enemy.blindUntil>2);
  assert.equal(refreshed.enemy.intimidateUntil,refreshed.elapsed+4);
  assert.equal(refreshed.enemy.blindUntil,refreshed.elapsed+5.6);

  const boss=build(PASSIVES,{boss:true});
  const bossProc=findAction(boss,s=>s.lastHit&&s.enemy.intimidateUntil>s.elapsed&&s.enemy.blindUntil>s.elapsed);
  assert.equal(bossProc.enemy.isBoss,true);
  assert.equal(bossProc.enemy.intimidateUntil,bossProc.elapsed+4);
  assert.equal(bossProc.enemy.blindUntil,bossProc.elapsed+5.6);
});

test('Intimidate 只将攻击直击伤害乘以 1.1，不改变法术、持续伤害或敌人反击',()=>{
  const attack=build(),intimidated=build();
  intimidated.enemy.intimidateUntil=10;
  const attackSeed=Array.from({length:1000},(_,i)=>i+1).find(seed=>rolls(seed,1)[0]<getStats(attack).hitChance);
  const plainHit=oneAction(attack,attackSeed),buffedHit=oneAction(intimidated,attackSeed);
  assert.ok(plainHit.lastHit&&buffedHit.lastHit);
  assert.ok(Math.abs(buffedHit.lastHit.mitigated/plainHit.lastHit.mitigated-1.1)<1e-9);

  const spell=build([],{skillId:'fireball'}),spellIntimidated=build([],{skillId:'fireball'});
  spellIntimidated.enemy.intimidateUntil=10;
  const plainSpell=oneAction(spell,13),buffedSpell=oneAction(spellIntimidated,13);
  assert.equal(buffedSpell.lastHit.amount,plainSpell.lastHit.amount);

  const dot=build([],{skillId:'fireball'}),dotIntimidated=build([],{skillId:'fireball'});
  for(const s of [dot,dotIntimidated]){
    s.enemy.ailments=[{kind:'ignite',rate:80,remaining:2}];s.enemy.hp=s.enemy.maxHp=1e9;
  }
  dotIntimidated.enemy.intimidateUntil=10;
  advanceGame(dot,.25);advanceGame(dotIntimidated,.25);
  assert.equal(dotIntimidated.enemy.dotDamage,dot.enemy.dotDamage);

  const incoming=build([],{skillId:'fireball'}),incomingIntimidated=build([],{skillId:'fireball'});
  for(const s of [incoming,incomingIntimidated]){s.enemy.interval=.25;s.enemy.damage=100;s.enemyTimer=0;}
  incomingIntimidated.enemy.intimidateUntil=10;
  const incomingSeed=Array.from({length:1000},(_,i)=>i+1).find(seed=>rolls(seed,1)[0]>=getStats(incoming).evasion);
  incoming.seed=incomingIntimidated.seed=incomingSeed;
  advanceGame(incoming,.25);advanceGame(incomingIntimidated,.25);
  assert.ok(incoming.lastWound?.amount>0);
  assert.deepEqual(incomingIntimidated.lastWound,incoming.lastWound);
});

test('活动状态经存档读取保留，在线与离线续算都在截止时间过期',()=>{
  const active=findAction(build(PASSIVES),s=>s.lastHit&&s.enemy.intimidateUntil>s.elapsed&&s.enemy.blindUntil>s.elapsed);
  const saved=reload(active);
  assert.equal(saved.enemy.intimidateUntil,active.enemy.intimidateUntil);
  assert.equal(saved.enemy.blindUntil,active.enemy.blindUntil);
  assert.equal(saved.enemy.blindEvasionReduction,.38);

  const online=reload(active),offline=structuredClone(online);
  for(const s of [online,offline]){socketSkill(s,'fireball');s.enemy.interval=10;s.enemy.damage=0;}
  for(let tick=0;tick<24;tick++)advanceGame(online,.25);
  claimOffline(offline,6);
  assert.deepEqual(offline,online);
  assert.ok(offline.enemy.intimidateUntil<=offline.elapsed);
  assert.ok(offline.enemy.blindUntil<=offline.elapsed);
  assert.equal(getStats(offline).enemyBlindEvasionReduction,0);
  assert.equal(getStats(offline).passiveCombatChecks.find(check=>check.condition==='enemyBlinded')?.active,false);
});
