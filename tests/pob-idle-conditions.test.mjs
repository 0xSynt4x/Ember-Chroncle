import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {outgoing} from '../src/combat/defense.mjs';
import {allyView} from '../src/ui/ally-view.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {grantMechanicTalent} from './mechanic-sources.mjs';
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
  // Ancestral Bond is the original totem source and grants +1 totem
  // limit (capacity 2).
  if (type === 'ally' && id === 'totem') return grantMechanicTalent(s, 'ancestralBond');
  throw new Error(`unknown mechanic source ${type}:${id}`);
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
  assert.match(view, /代施图腾 · 先祖魂约天赋/);
  assert.match(view, /图腾 2\.76 秒/);
  advanceGame(s, 2.75);
  assert.equal(s.allies.units.length, 0);
  const resumed = reload(s);
  advanceGame(resumed, .25);
  assert.equal(resumed.allies.units.length, 2);
  resumed.allies.units[0].hp = .01;
  resumed.enemy.tauntUntil = resumed.elapsed + 3; // lethal swing targets the totem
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

for (const [classId, id, color] of [
  ['ranger',58921,'frenzy'], ['witch',41476,'power'], ['warrior',64882,'endurance'],
]) {
  test(`PoB ${id} grants ${color} charges on kill without an orb support`, () => {
    const s = encounter(classId, id);
    assert.equal(s.charges.enabled, true);
    const minimum = id === 58921 || id === 64882 ? [0] : [];
    // Pack enemies die as a pool when hp drops to a member's hp;
    // shrink the pack too so the killing blow is a real hit.
    const setHp1 = state => {
      state.enemy.hp = 1;
      if (state.enemy.pack) Object.assign(state.enemy.pack,
        {alive:1, memberHp:1, lastHp:1, leaderAlive:true});
    };
    const killSeed=seedFor(s,candidate=>candidate.charges.stacks[color].length>minimum.length,setHp1);
    const nonlethal = structuredClone(s);
    hit(nonlethal, killSeed);
    assert.equal(nonlethal.kills, 0);
    assert.deepEqual(nonlethal.charges.stacks, {
      power:color === 'power' ? minimum : [],
      frenzy:color === 'frenzy' ? minimum : [],
      endurance:color === 'endurance' ? minimum : [],
    });
    setHp1(s);
    hit(s, killSeed);
    assert.equal(s.kills, 1);
    const loaded = reload(s);
    assert.deepEqual(loaded.charges.stacks[color], [...minimum, 10]);
    action(loaded, 'refund-node', {nodeId:`pob-${id}`});
    assert.equal(loaded.charges.enabled, false);
    assert.deepEqual(loaded.charges.stacks[color], []);
  });
}

test('PoB 51559 rolls endurance on melee critical hits and never grants ordinary hit charges', () => {
  const s = encounter('warrior', 51559);
  assert.equal(s.charges.enabled, true);
  const noncritSeed=seedFor(s,(_,result)=>!result.crit);
  const critSeed=seedFor(s,(candidate,result)=>result.crit&&candidate.charges.stacks.endurance.length>0);
  assert.equal(hit(s, noncritSeed).crit, false);
  assert.equal(s.charges.stacks.endurance.length, 0);
  assert.equal(hit(s, critSeed).crit, true);
  assert.deepEqual(reload(s).charges.stacks, {power:[], frenzy:[], endurance:[10]});
});

test('PoB 65107 Bastion Breaker overwhelms 20% physical reduction on hits; bleed uses monster-mod reduction', () => {
  const s = encounter('warrior', 65107);
  s.zoneId = s.highestZone = 5;
  const stats = getStats(s);
  near(stats.overwhelmPct, .2);
  // Ordinary monsters have no inherent physical reduction (PoB口径);
  // steel-infused supplies 30% (3.19). Overwhelm subtracts 20 points
  // from the total on hits only, so bleed still takes the full 30%.
  near(outgoing(s, s.enemy, 100, {}, 'bleed', stats), 100);
  s.enemy.monsterMods = ['steel-infused'];
  s.enemy.armour = 0;
  near(outgoing(s, s.enemy, 100, {}, 'bleed', stats), 70);
  near(outgoing(s, s.enemy, 100, {physical:100}, undefined, stats), 90);
});
