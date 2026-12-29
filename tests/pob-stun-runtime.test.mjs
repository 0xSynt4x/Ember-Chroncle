import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports} from './support-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {makePobMod,pobMod} from '../src/items/pob-mods.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);
const reload = state => deserializeGame(serializeGame(state));

function act(state, type, payload) {
  const result = perform(state, type, payload);
  assert.ok(result.ok, `${type}: ${result.message}`);
}

function activeGem(state) {
  const active=equippedGemGroups(state).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  return active.instance;
}

function encounter(classId, passiveIds, skillId) {
  const state = createGame(classId, 871);
  state.level = 100;
  equipGemAttributes(state);
  for (const id of passiveIds) {
    if (!state.allocated.includes(`pob-${id}`)) act(state, 'allocate-path', {nodeId:`pob-${id}`});
  }
  const definition=SKILLS.find(skill=>skill.id===skillId);
  const weaponType={warrior:'axe',witch:'wand',templar:'mace',duelist:'sword'}[classId]??definition.weapons[0];
  assert.ok(definition.weapons.includes(weaponType),`${skillId} must support ${weaponType}`);
  const weapon=generateItem(state,1,'normal','weapon',weaponType);
  // Pin a one-handed base: a random sword/axe/mace base can be two-handed,
  // which then blocks shield fixtures downstream.
  const oneHanded={sword:'Rusted Sword',axe:'Rusted Hatchet',mace:'Driftwood Club',wand:'Driftwood Wand'}[weaponType];
  if (oneHanded) applyBase(weapon, ITEM_BASES.find(base => base.english === oneHanded));
  weapon.sockets=socketLayoutWithMainLink(['白']);
  state.inventory.push(weapon);
  act(state,'equip',{id:weapon.id,slot:'weapon'});
  const main=createGemInstance(state,skillId,{level:20});
  act(state,'gem-socket',{slot:'weapon',index:0,id:main.id});
  gemRuntimeFor(state,main.id).actionTimer=0;
  const stats = getStats(state);
  assert.equal(stats.gemLayout.mainActive, true);
  state.playerHp = stats.maxHp;
  state.mana = stats.manaCap;
  state.running = true;
  state.autoFlask = false;
  advanceGame(state, .25);
  Object.assign(state.enemy, {hp:1e8,maxHp:1e8,interval:10,damage:0});
  gemRuntimeFor(state,activeGem(state).id).actionTimer = 0;
  return state;
}

function refund(state, id) {
  state.currency.regret = 1;
  act(state, 'refund-node', {nodeId:`pob-${id}`});
}

function hit(state, seed) {
  state.seed = seed;
  state.enemy.maxHp = getStats(state).typedDamage * 8;
  state.enemy.hp = state.enemy.maxHp * .8;
  gemRuntimeFor(state,activeGem(state).id).actionTimer = getStats(state).interval;
  state.mana = getStats(state).manaCap;
  advanceGame(state, .25);
  return state.lastHit?.at === state.elapsed;
}

function incoming(state, seed) {
  const stats = getStats(state);
  state.seed = seed;
  state.playerHp = stats.maxHp;
  state.enemy.damage = stats.maxHp * .22;
  state.enemyTimer = state.enemy.interval - .25;
  advanceGame(state, .25);
}

// 3.19 casting-stun avoidance: tree nodes total 55%; a Shaper gloves
// suffix adds 30%. 85% is not a guarantee, so find a seed whose
// avoidance roll succeeds instead of assuming 100%.
function equipCastingGloves(state) {
  const gloves = generateItem(state, 100, 'rare', 'gloves');
  gloves.influences = ['shaper'];
  const affix = makePobMod(gloves, 'ChanceToAvoidInterruptionWhileCastingUber3', () => 1);
  assert.ok(affix);
  gloves[pobMod(affix.id).side].push(affix);
  state.inventory.push(gloves);
  act(state, 'equip', {id:gloves.id, slot:'gloves'});
}
function incomingStunned(state, wantProtected) {
  for (let sample = 1; sample <= 400; sample++) {
    const seed = (sample * 7919) >>> 0 || 1;
    const trial = structuredClone(state);
    incoming(trial, seed);
    const protectedCast = trial.recent.uninterruptedCast === trial.elapsed;
    if (trial.stunTimer > 0 && protectedCast === wantProtected) {
      incoming(state, seed);
      return;
    }
  }
  assert.fail('no seed produced the required stunned hit');
}

test('本地 PoB 将双倍晕眩和施法中断防护定义为独立机制', async (t) => {
  let parser, offence, defence;
  try {
    [parser, offence, defence] = await Promise.all([
      readFile(new URL('../PathOfBuilding-dev/src/Modules/ModParser.lua', import.meta.url), 'utf8'),
      readFile(new URL('../PathOfBuilding-dev/src/Modules/CalcOffence.lua', import.meta.url), 'utf8'),
      readFile(new URL('../PathOfBuilding-dev/src/Modules/CalcDefence.lua', import.meta.url), 'utf8'),
    ]);
  } catch (error) {
    if (error.code === 'ENOENT') { t.skip('local PoB source snapshot not present'); return; }
    throw error;
  }
  assert.ok(parser.includes('["to double stun duration"] = "DoubleEnemyStunDurationChance"'));
  assert.ok(parser.includes('["to ignore stuns while casting"] = "AvoidInterruptStun"'));
  assert.ok(offence.includes('maximumStunDuration = maximumStunDuration * 2'));
  assert.ok(offence.includes('output.EnemyStunDuration = output.EnemyStunDuration * (1 + chanceToDouble / 100)'));
  assert.ok(defence.includes('output.InterruptStunAvoidChance = m_min(modDB:Sum("BASE", nil, "AvoidInterruptStun"), 100)'));
});

test('巨人从正常重击命中掷出双倍或普通晕眩，覆盖自身增幅与已有较长控制', () => {
  const build = encounter('warrior', [38922], 'heavy');
  const baseDuration = .35 * (1 + getStats(build).stunDuration);
  const results = new Set();
  for (let seed = 1; seed <= 160 && results.size < 2; seed++) {
    const state = structuredClone(build);
    hit(state, seed);
    if (!state.enemy || state.enemy.stun <= 0 || state.enemy.hp <= 0) continue;
    const control = structuredClone(build);
    refund(control, 38922);
    hit(control, seed);
    near(control.enemy.stun, baseDuration);
    assert.ok(Math.abs(state.enemy.stun - baseDuration) < 1e-8 ||
      Math.abs(state.enemy.stun - baseDuration * 2) < 1e-8);
    results.add(Math.round(state.enemy.stun / baseDuration));
  }
  assert.deepEqual([...results].sort(), [1,2]);

  const controlled = structuredClone(build);
  controlled.enemy.stun = baseDuration * 3;
  hit(controlled, 1);
  near(controlled.enemy.stun, baseDuration * 3 - .25);
});

test('合法叠加的双倍晕眩最长结果可保存，返还后维持剩余时长，离线一致', () => {
  const build = encounter('warrior', [38922,35436,2411,49318,34666,15438,29034,46756,57923,43822,8500,5126], 'heavy');
  const main=activeGem(build);
  act(build,'gem-unsocket',{slot:'weapon',index:0});
  const maul = generateItem(build, 1, 'normal', 'weapon', 'mace');
  maul.sockets=socketLayoutWithMainLink(['白']);
  applyBase(maul, ITEM_BASES.find(base => base.english === 'Driftwood Maul'), () => .5);
  build.inventory.push(maul);
  act(build, 'equip', {id:maul.id,slot:'weapon'});
  act(build,'gem-socket',{slot:'weapon',index:0,id:main.id});
  near(getStats(build).doubleStunDurationChance, .4); // 3.19 树:巨人.2+动能冲击.1+锤小点.1
  build.enemy.maxHp = 1e8;
  build.enemy.hp = build.enemy.maxHp * .8;
  const baseDuration = .35 * (1 + getStats(build).stunDuration);
  let state;
  for (let seed = 1; seed <= 160; seed++) {
    const candidate = structuredClone(build);
    hit(candidate, seed);
    if (candidate.enemy?.hp > 0 && Math.abs(candidate.enemy.stun - baseDuration * 2) < 1e-8) {state = candidate;break;}
  }
  assert.ok(state);
  assert.ok(state.enemy.stun > 2);
  const resumed = reload(state);
  near(resumed.enemy.stun, state.enemy.stun);
  refund(resumed, 8500);
  near(resumed.enemy.stun, state.enemy.stun);
  assert.notEqual(getStats(resumed).stunDuration, getStats(state).stunDuration);
  const duration = resumed.enemy.stun;
  resumed.stunTimer = .35;
  gemRuntimeFor(resumed,activeGem(resumed).id).actionTimer = 0;
  advanceGame(resumed, .25);
  near(resumed.enemy.stun, duration - .25);
  const away = reload(state), live = structuredClone(away);
  claimOffline(away, 10);
  for (let tick = 0; tick < 40; tick++) advanceGame(live, .25);
  assert.deepEqual(away.enemy, live.enemy);
  assert.equal(away.seed, live.seed);
  assert.equal(away.actionCount, live.actionCount);
});

const castingNodes = [11659,11128,8135];

test('施法中受击保留晕眩状态，但受保护的自动法术仍能完成当前施法', () => {
  for (const [classId, skillId, protectedCast] of [['witch','fireball',true],['templar','heavy',false]]) {
    const state = encounter(classId, castingNodes, skillId);
    equipCastingGloves(state);
    near(getStats(state).castingStunAvoidance, .85);
    gemRuntimeFor(state,activeGem(state).id).actionTimer = .25;
    incomingStunned(state, protectedCast);
    assert.ok(state.lastWound?.mitigated > 0);
    assert.ok(state.stunTimer > 0);
    if (protectedCast) assert.equal(state.recent.uninterruptedCast, state.elapsed);
    else assert.equal(state.recent.uninterruptedCast, undefined);
    if (protectedCast) {
      const saved = reload(state);
      assert.equal(saved.recent.uninterruptedCast, state.recent.uninterruptedCast);
      const step = .25;
      saved.stunTimer = Math.max(saved.stunTimer, step * 2);
      gemRuntimeFor(saved,activeGem(saved).id).actionTimer = getStats(saved).interval - step;
      const interrupted = structuredClone(saved);
      delete interrupted.recent.uninterruptedCast;
      const before = saved.actionCount;
      advanceGame(saved, step);
      advanceGame(interrupted, step);
      assert.equal(saved.actionCount, before + 1);
      assert.equal(interrupted.actionCount, before);
      assert.ok(saved.stunTimer > 0);
    }
  }
});

test('缺蓝、属性不符和召唤主技能均不能借施法防护免晕', () => {
  for (const mode of ['starved','requirements','summon']) {
    const state = encounter('witch', castingNodes, mode === 'summon' ? 'summon' : 'fireball');
    equipCastingGloves(state);
    if (mode === 'starved') {
      linkSupports(state, ['echo','faster-casting','crit-damage']);
      assert.ok(getStats(state).manaRegen / 4 < getStats(state).manaCost);
      state.mana = 0;
      gemRuntimeFor(state,activeGem(state).id).actionTimer = getStats(state).interval;
    } else if (mode === 'requirements') {
      for (const slot of ['ring1','ring2','amulet']) act(state, 'unequip', {id:state.equipment[slot].id});
      assert.equal(getStats(state).gemLayout.mainActive, false);
      gemRuntimeFor(state,activeGem(state).id).actionTimer = 0;
    } else gemRuntimeFor(state,activeGem(state).id).actionTimer = 0;
    incomingStunned(state, false);
    assert.ok(state.lastWound?.mitigated > 0, mode);
    assert.ok(state.stunTimer > 0, mode);
  }
});

test('施法防护由已有行动时钟重建，读档与离线受击一致', () => {
  const state = encounter('witch', castingNodes, 'fireball');
  equipCastingGloves(state);
  gemRuntimeFor(state,activeGem(state).id).actionTimer = .25;
  // Pick a seed whose 85% avoidance roll succeeds in this exact setup.
  state.seed = (() => {
    for (let sample = 1; sample <= 200; sample++) {
      const seed = (sample * 7919) >>> 0 || 1;
      const trial = structuredClone(state);
      trial.seed = seed;
      trial.enemy.damage = getStats(trial).maxHp * .22;
      trial.enemyTimer = trial.enemy.interval - .25;
      advanceGame(trial, .25);
      if (trial.recent.uninterruptedCast === trial.elapsed) return seed;
    }
    assert.fail('no seed passed the casting-stun avoidance roll');
  })();
  state.enemy.damage = getStats(state).maxHp * .22;
  state.enemyTimer = state.enemy.interval - .25;
  const away = reload(state);
  advanceGame(state, .25);
  claimOffline(away, .25);
  assert.equal(state.recent.uninterruptedCast, state.elapsed);
  assert.equal(away.recent.uninterruptedCast, state.recent.uninterruptedCast);
  assert.deepEqual(away.enemy, state.enemy);
  assert.equal(away.seed, state.seed);
  assert.equal(away.stunTimer, state.stunTimer);
  near(away.playerHp, state.playerHp);
});

