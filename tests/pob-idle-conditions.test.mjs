import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {hasActiveMark} from '../src/skills/curses.mjs';
import {curseView} from '../src/ui/curse-view.mjs';
import {allyView} from '../src/ui/ally-view.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {grantMechanicGem, grantMechanicTalent} from './mechanic-sources.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const reload = state => deserializeGame(serializeGame(state));

function action(s, type, payload) {
  const result = perform(s, type, payload);
  assert.ok(result.ok, `${type} ${result.message}`);
}

function activeGem(s) {
  const active=equippedGemGroups(s).flatMap(group=>group.active).find(member=>member.instance);
  assert.ok(active,'expected an equipped active gem instance');
  return active.instance;
}

function socketMainSkill(s,classId) {
  const skillId={witch:'fireball',ranger:'ice-shot',warrior:'cleave'}[classId]??'cleave';
  const weaponType={witch:'wand',ranger:'bow',warrior:'axe'}[classId]??'axe';
  const definition=SKILLS.find(skill=>skill.id===skillId);
  assert.ok(definition.weapons.includes(weaponType),`${skillId} must support ${weaponType}`);
  const weapon=generateItem(s,1,'normal','weapon',weaponType);
  weapon.sockets=socketLayoutWithMainLink(['白']);
  s.inventory.push(weapon);
  action(s,'equip',{id:weapon.id,slot:'weapon'});
  const instance=createGemInstance(s,skillId,{level:20});
  action(s,'gem-socket',{slot:'weapon',index:0,id:instance.id});
  return instance;
}

function encounter(classId, ...nodes) {
  const s = createGame(classId, 71);
  s.level = 100;
  s.currency.regret = 3;
  equipGemAttributes(s);
  for (const id of nodes) action(s, 'allocate-path', {nodeId:`pob-${id}`});
  const main=socketMainSkill(s,classId);
  gemRuntimeFor(s,main.id).actionTimer=0;
  const stats = getStats(s);
  s.mana = stats.manaCap;
  s.playerHp = stats.maxHp;
  s.running = true;
  s.autoFlask = false;
  advanceGame(s, .25);
  Object.assign(s.enemy, {maxHp:1e7, hp:1e7, interval:10, damage:1});
  return s;
}

function activate(s, type, id) {
  // mechanic-ally-totem was deleted; Ancestral Bond is the remaining
  // original totem source and grants +1 totem limit (capacity 2).
  if (type === 'ally' && id === 'totem') return grantMechanicTalent(s, 'ancestralBond');
  grantMechanicGem(s, type, id);
}

function hit(s, seed = 10000) {
  s.seed = seed;
  gemRuntimeFor(s,activeGem(s).id).actionTimer = getStats(s).interval;
  advanceGame(s, .25);
  assert.equal(s.lastHit?.at, s.elapsed);
  return structuredClone(s.lastHit);
}

function seedFor(s,predicate,prepare=()=>{}) {
  for(let seed=1;seed<=1000;seed++) {
    const candidate=structuredClone(s);
    prepare(candidate);
    const result=hit(candidate,seed);
    if(predicate(candidate,result))return seed;
  }
  assert.fail('No deterministic seed matched the configured gem instance');
}

test('totem placement speed shortens initial deployment and replacement after a lethal hit', () => {
  const s = encounter('witch', 63933);
  activate(s, 'ally', 'totem');
  const stats = getStats(s);
  assert.equal(s.allies.mode, 'totem', '先祖魂约自动派生图腾模式');
  near(stats.totemPlacementSpeed, .45);
  near(s.allies.ready - s.elapsed, 4 / 1.45);
  const view = allyView(s, stats.mechanicAccess.allies, stats);
  assert.match(view, /有效来源 · 代施图腾/);
  assert.match(view, /图腾 2\.76 秒/);
  advanceGame(s, 2.75);
  assert.equal(s.allies.units.length, 0);
  const resumed = reload(s);
  advanceGame(resumed, .25);
  assert.equal(resumed.allies.units.length, 2);
  resumed.allies.units[0].hp = .01;
  resumed.seed = 10000;
  resumed.enemyTimer = resumed.enemy.interval;
  gemRuntimeFor(resumed,activeGem(resumed).id).actionTimer = 0;
  advanceGame(resumed, .25);
  assert.equal(resumed.allies.deaths, 1);
  near(resumed.allies.ready - resumed.elapsed, 4 / 1.45);
  const offline = reload(resumed), live = structuredClone(offline);
  claimOffline(offline, 6);
  for (let i = 0; i < 24; i++) advanceGame(live, .25);
  assert.deepEqual(offline, live);
  assert.equal(live.allies.units.length, 2);
  assert.ok(live.allies.hits > 0);
});

test('totem critical passives scale proxy hit expectation independently of the main skill', () => {
  const s = encounter('witch', 44562);
  activate(s, 'ally', 'totem');
  const control = structuredClone(s);
  action(control, 'refund-node', {nodeId:'pob-44562'});
  for (const state of [s, control]) {
    const stats = getStats(state);
    near(stats.critChance, .05);
    near(stats.critMulti, 1.5);
    advanceGame(state, 5.5);
    assert.ok(state.allies.hits > 0);
    const chance = .05 * (1 + stats.totemCritChancePct);
    const factor = (1 + chance * ((stats.critMulti - 1) + stats.totemCritMulti)) / (1 + .05 * (stats.critMulti - 1));
    near(state.allies.damage, state.allies.hits * stats.triggerBase * .65 * factor);
  }
  assert.ok(s.allies.damage > control.allies.damage);
  assert.equal(s.seed, control.seed);
  // Ancestral Bond: the player does not cast personally, so no player hit.
  assert.equal(s.lastHit, undefined);
  assert.equal(control.lastHit, undefined);
});

// Skipped: the curse-support-* gems were deleted and no original curse gem
// feeds the curse/mark system (socketable PoB curse gems do not apply
// s.curses), so there is no curse/mark source left to exercise.
test.skip('a 15% longer curse keeps its expiry through refund and saves, then refreshes at the current duration', () => {
  const s = encounter('witch', 51191);
  equipGemAttributes(s);
  activate(s, 'curse', 'chains');
  activate(s, 'curse', 'hunt');
  hit(s);
  near(s.enemy.curseUntil - s.elapsed, 6.9);
  const stats = getStats(s);
  const view = curseView(s, stats.mechanicAccess.curses, stats);
  assert.match(view, /诅咒与印记均持续 6\.9 秒/);
  assert.match(view, /主技能命中时自动施加/);
  action(s, 'refund-node', {nodeId:'pob-51191'});
  const resumed = reload(s);
  assert.equal(hasActiveMark(resumed), true);
  near(resumed.enemy.curseUntil - resumed.elapsed, 6.9);
  for (const patch of [{curseDuration:6.8}, {curseDuration:10.5}, {curseUntil:resumed.enemy.curseUntil + .25}]) {
    assert.throws(() => reload({...resumed, enemy:{...resumed.enemy, ...patch}}), /诅咒/);
  }
  hit(resumed);
  near(resumed.enemy.curseUntil - resumed.elapsed, 6);
  assert.equal(resumed.enemy.curseDuration, undefined);
  action(resumed, 'support', {id:'curse-support-hunt'});
  assert.equal(getStats(resumed).mechanicAccess.curses.hunt, false);
  assert.equal(hasActiveMark(resumed), true, '移除来源停止新施加，现有目标效果按剩余时间结束');
  resumed.elapsed = resumed.enemy.curseUntil;
  assert.equal(hasActiveMark(resumed), false);
});

// Skipped: the curse-support-* gems were deleted and no original curse gem
// feeds the curse/mark system (socketable PoB curse gems do not apply
// s.curses), so there is no curse/mark source left to exercise.
test.skip('a mark empowers later hits and damaging ailments, reduces enemy accuracy and grants four seconds of speed', () => {
  const s = encounter('ranger', 4269, 32681, 25738);
  activate(s, 'curse', 'hunt');
  const before = getStats(s);
  assert.equal(hasActiveMark(s), false);
  const opener = hit(s);
  // Ice Shot settles in segments: the first segment applies the mark, so
  // the final segment already benefits from it, exactly like later hits.
  assert.ok(opener.segment > 1);
  near(opener.amount, opener.raw * 1.4 * 1.1 * 1.12);
  assert.equal(s.recent.markCast, s.elapsed);
  const followup = hit(s);
  near(followup.amount, followup.raw * 1.4 * 1.1 * 1.12);
  const marked = reload(s);
  const stats = getStats(marked);
  near(stats.attackSpeed - before.attackSpeed, .1);
  near(stats.movementSpeed - before.movementSpeed, .1);
  for (const kind of ['bleed', 'ignite', 'poison']) {
    near(outgoing(marked, marked.enemy, 100, {}, kind, stats), 154);
  }
  near(outgoing(marked, marked.enemy, 100, {}, 'burn', stats), 110);
  const unmarked = structuredClone(marked);
  // Removing a support stops future applications but leaves existing target effects intact.
  unmarked.curses = [];
  delete unmarked.enemy.curseUntil;
  delete unmarked.enemy.curseDuration;
  delete unmarked.enemy.lastingHex;
  for (const state of [marked, unmarked]) {
    state.seed = 2000; // .1239 lies between .085 evasion and .1765 against the marked enemy.
    gemRuntimeFor(state,activeGem(state).id).actionTimer = 0;
    state.enemyTimer = state.enemy.interval;
    advanceGame(state, .25);
  }
  assert.equal(marked.lastWound, undefined);
  assert.equal(unmarked.lastWound.at, unmarked.elapsed);
  marked.elapsed = marked.recent.markCast + 4;
  assert.equal(hasActiveMark(marked), true);
  near(getStats(marked).attackSpeed, before.attackSpeed);
  marked.elapsed = marked.enemy.curseUntil;
  assert.equal(hasActiveMark(marked), false);
  near(outgoing(marked, marked.enemy, 100, {}, 'bleed', getStats(marked)), 100);
});

// Skipped: the curse-support-* gems were deleted and no original curse gem
// feeds the curse/mark system (socketable PoB curse gems do not apply
// s.curses), so there is no curse/mark source left to exercise.
test.skip('culling and extra charges require a live mark, and hexes alone do not qualify', () => {
  for (const id of ['hunt', 'chains']) {
    const s = encounter('ranger', 41595);
    equipGemAttributes(s);
    activate(s, 'curse', id);
    s.flaskCharges = s.manaFlask.charges = 0;
    s.enemy.hp = s.enemy.maxHp * .09;
    hit(s);
    const marked = id === 'hunt';
    assert.equal(s.kills, marked ? 1 : 0);
    if (marked) {
      assert.equal(s.recent.cull, s.elapsed);
    } else {
      assert.equal(s.recent.markCast, undefined);
      s.enemy.hp = 1;
      hit(s);
      assert.equal(s.recent.cull, undefined);
    }
    near(s.flaskCharges, marked ? 1.4 : 1);
    near(s.manaFlask.charges, marked ? 1.4 : 1);
  }
});

for (const [classId, id, color] of [
  ['ranger',58921,'frenzy'], ['witch',41476,'power'], ['warrior',64882,'endurance'],
]) {
  test(`PoB ${id} grants ${color} charges on kill without an orb support`, () => {
    const s = encounter(classId, id);
    action(s, 'orb', {id:'retain'});
    const minimum = id === 58921 || id === 64882 ? [0] : [];
    const killSeed=seedFor(s,candidate=>candidate.charges.stacks[color].length>minimum.length,candidate=>{candidate.enemy.hp=1;});
    const nonlethal = structuredClone(s);
    hit(nonlethal, killSeed);
    assert.equal(nonlethal.kills, 0);
    assert.deepEqual(nonlethal.charges.stacks, {
      power:color === 'power' ? minimum : [],
      frenzy:color === 'frenzy' ? minimum : [],
      endurance:color === 'endurance' ? minimum : [],
    });
    s.enemy.hp = 1;
    hit(s, killSeed);
    assert.equal(s.kills, 1);
    const loaded = reload(s);
    assert.deepEqual(loaded.charges.stacks[color], [...minimum, 4]);
    action(loaded, 'refund-node', {nodeId:`pob-${id}`});
    assert.equal(loaded.charges.enabled, false);
    assert.deepEqual(loaded.charges.stacks[color], []);
  });
}

test('PoB 51559 rolls endurance on melee critical hits and never grants ordinary hit charges', () => {
  const s = encounter('warrior', 51559);
  action(s, 'orb', {id:'retain'});
  const noncritSeed=seedFor(s,(_,result)=>!result.crit);
  const critSeed=seedFor(s,(candidate,result)=>result.crit&&candidate.charges.stacks.endurance.length>0);
  assert.equal(hit(s, noncritSeed).crit, false);
  assert.equal(s.charges.stacks.endurance.length, 0);
  assert.equal(hit(s, critSeed).crit, true);
  assert.deepEqual(reload(s).charges.stacks, {power:[], frenzy:[], endurance:[4]});
});

test('PoB 65107 sometimes bypasses physical reduction on hits while bleed always uses it', () => {
  const s = encounter('warrior', 65107);
  s.zoneId = s.highestZone = 5;
  const stats = getStats(s);
  near(stats.ignorePhysicalReductionChance, .5);
  const normalSeed=seedFor(s,(_,result)=>result.mitigated<result.raw);
  const bypassSeed=seedFor(s,(_,result)=>result.mitigated===result.raw);
  const normal = hit(s, normalSeed), bypass = hit(s, bypassSeed);
  near(normal.mitigated, normal.raw * (1 - .012 * 5 * .7));
  near(bypass.mitigated, bypass.raw);
  near(outgoing(s, s.enemy, 100, {}, 'bleed', stats), 95.8);
});
