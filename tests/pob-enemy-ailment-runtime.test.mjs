import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, serializeGame,
} from '../src/core/engine.mjs';
import {dummyMeter, enemyDefense, outgoing, strike} from '../src/combat/defense.mjs';
import {applyPobUnique, POB_UNIQUES} from '../src/items/pob-uniques.mjs';
import {utilityHit} from '../src/combat/combat-utility.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {SKILLS} from '../src/skills/skill-data.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {grantMechanicGem} from './mechanic-sources.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';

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
  for (const id of passiveIds) act(state, 'allocate-path', {nodeId:`pob-${id}`});
  const definition=SKILLS.find(skill=>skill.id===skillId);
  const weaponType={witch:'wand',ranger:'bow',shadow:'dagger',duelist:'sword'}[classId]??definition.weapons[0];
  assert.ok(definition.weapons.includes(weaponType),`${skillId} must support ${weaponType}`);
  const weapon=generateItem(state,1,'normal','weapon',weaponType);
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
  state.enemy = {name:'PoB 异常结算目标', hp:1e8, maxHp:1e8, damage:0, interval:10, isBoss:false, actions:0,startedAt:state.elapsed,
    ailments:[], chill:0, chillTime:0, shock:0, shockTime:0, stun:0};
  state.deployments.targetAt=state.enemy.startedAt;
  return state;
}

function hitOnce(state) {
  const stats = getStats(state);
  gemRuntimeFor(state,activeGem(state).id).actionTimer = stats.interval;
  state.mana = stats.manaCap;
  state.seed = 1;
  advanceGame(state, .25);
  assert.equal(state.lastHit?.at, state.elapsed, 'the normal automatic main-skill hit must land');
  return state.lastHit;
}

test('Winter’s Embrace adds freeze duration to elemental duration while leaving chill duration independent', () => {
  const state = encounter('ranger', [41870], 'ice-shot');
  const unique = POB_UNIQUES.find(item => item.english === "Rashkaldor's Patience");
  const amulet = generateItem(state, 100, 'unique', 'amulet', undefined, unique.id);
  state.inventory.push(applyPobUnique(amulet, unique.id, () => 0));
  act(state, 'equip', {id:amulet.id, slot:'amulet'});
  const stats = getStats(state);
  near(stats.freezeDurationPct, .6);
  near(stats.elementalAilmentDurationPct, -.2);
  const control = structuredClone(state);
  control.currency.regret = 1;
  act(control, 'refund-node', {nodeId:'pob-41870'});

  hitOnce(control);
  hitOnce(state);
  near(control.enemy.frozen, .8);
  near(control.enemy.stun, .8);
  near(state.enemy.frozen, 1.4);
  near(state.enemy.stun, 1.4);
  near(control.enemy.chillTime, 1.6);
  near(state.enemy.chillTime, 1.6);

  const resumed = reload(state);
  near(resumed.enemy.frozen, 1.4);
  near(resumed.enemy.stun, 1.4);
  resumed.currency.regret = 1;
  act(resumed, 'refund-node', {nodeId:'pob-41870'});
  hitOnce(resumed);
  near(resumed.enemy.frozen, 1.15);
  near(resumed.enemy.stun, 1.15);
  near(resumed.enemy.chillTime, 1.6);

  const offline = reload(state), online = structuredClone(offline);
  claimOffline(offline, 2);
  for (let tick = 0; tick < 8; tick++) advanceGame(online, .25);
  assert.deepEqual(offline, online);
});

test('Snowforged changes elemental resistance only after a live main-skill chill and stops on expiry', () => {
  const state = encounter('ranger', [42649], 'ice-shot');
  const enemy = state.enemy;
  assert.equal(getStats(state).enemyElementalResistance, undefined);
  // Ice Shot hits in two segments: the projectile applies the chill, so
  // only the following cold cone segment of the same cast benefits. A
  // pre-chilled clone takes more total damage because its projectile
  // segment benefits as well.
  const preChilled = structuredClone(state);
  preChilled.enemy.chill = .2;
  preChilled.enemy.chillTime = 2;
  const first = hitOnce(state);
  const preFirst = hitOnce(preChilled);
  assert.equal(first.segment, 2);
  assert.equal(first.activeSegmentPart, 'cone');
  near(first.mitigated, first.raw * 1.05);
  near(preFirst.raw, first.raw);
  near(preFirst.mitigated, first.mitigated);
  assert.ok(1e8 - preChilled.enemy.hp > 1e8 - enemy.hp,
    'the projectile segment benefits only when the chill was already live');
  const active = getStats(state);
  near(active.enemyElementalResistance, -.05);
  assert.deepEqual(enemyDefense(state, enemy, active).resistance, {fire:-.05,cold:-.05,lightning:-.05,chaos:0});
  near(outgoing(state, enemy, 100, {physical:1}, null, active), 100);
  near(outgoing(state, enemy, 100, {chaos:1}, null, active), 100);
  for (const type of ['fire','cold','lightning']) near(strike(state, enemy, 100, {[type]:1}, null, active), 105);
  near(outgoing(state, enemy, 100, null, 'ignite', active), 105);
  near(outgoing(state, enemy, 100, null, 'poison', active), 100);
  const expected = outgoing(state, enemy, first.raw, first.activeDamageParts, null, active);
  const second = hitOnce(state);
  near(second.raw, first.raw);
  near(second.mitigated, expected);
  assert.ok(second.mitigated > second.raw);

  enemy.chillTime = 0;
  enemy.ailments = [];
  const expired = getStats(state);
  assert.equal(expired.enemyElementalResistance, undefined);
  assert.deepEqual(enemyDefense(state, enemy, expired).resistance, {fire:0,cold:0,lightning:0,chaos:0});
  enemy.ailments.push({kind:'ignite',remaining:1,rate:2});
  near(getStats(state).enemyElementalResistance, -.05);
});

test('stacked real freeze-duration passives and unique ailments survive saves beyond three seconds', () => {
  const state = encounter('witch', [41870,21460,14209,42686], 'frost');
  for (const name of ["Leper's Alms",'The Tempest Rising']) {
    const definition = POB_UNIQUES.find(item => item.english === name);
    const item = generateItem(state, 100, 'unique', definition.slot, undefined, definition.id);
    state.inventory.push(applyPobUnique(item, definition.id, () => 1));
    act(state, 'equip', {id:item.id,slot:definition.slot});
  }
  const stats = getStats(state);
  near(stats.coldAilmentDurationPct, .7);
  near(stats.ailmentDurationPct, .65);
  near(stats.elementalAilmentDurationPct, .2);
  near(stats.freezeDurationPct, .6);
  hitOnce(state);
  near(state.enemy.frozen, 3.15);
  near(state.enemy.stun, 3.15);
  const resumed = reload(state);
  near(resumed.enemy.frozen, 3.15);
  near(resumed.enemy.stun, 3.15);
  resumed.stunTimer = 1;
  advanceGame(resumed, .25);
  near(resumed.enemy.frozen, 2.9);
  near(resumed.enemy.stun, 2.9);
  const invalid = structuredClone(state);
  invalid.enemy.frozen = 1e7 + 1;
  assert.throws(() => reload(invalid), /敌人冰冻时间无效/);
});

test('Serpentine Spellslinger reduces chaos resistance for real poison and all chaos damage paths', () => {
  const state = encounter('shadow', [58032], 'viper');
  assert.equal(getStats(state).enemyChaosResistance, undefined);
  for (let count = 0; count < 8 && !state.enemy.ailments.some(effect => effect.kind === 'poison'); count++) hitOnce(state);
  assert.ok(state.enemy.ailments.some(effect => effect.kind === 'poison' && effect.rate > 0));
  const active = getStats(state);
  near(active.enemyChaosResistance, -.05);
  assert.deepEqual(enemyDefense(state, state.enemy, active).resistance, {fire:0,cold:0,lightning:0,chaos:-.05});
  near(strike(state, state.enemy, 100, {chaos:1}, null, active), 105);
  near(outgoing(state, state.enemy, 100, null, 'poison', active), 105);
  near(outgoing(state, state.enemy, 100, null, 'decay', active), 105);
  near(outgoing(state, state.enemy, 100, {fire:1}, null, active), 100);
  near(outgoing(state, state.enemy, 100, null, 'bleed', active), 100);
  state.enemy.ailments = [];
  const expired = getStats(state);
  assert.equal(expired.enemyChaosResistance, undefined);
  near(outgoing(state, state.enemy, 100, null, 'poison', expired), 100);
});

test('Storm Weaver adds elemental damage taken to Shock per hit channel and per damage-over-time type', () => {
  const state = encounter('witch', [32455], 'frost');
  Object.assign(state.enemy, {shock:.2,shockTime:4});
  const stats = getStats(state);
  near(stats.enemyElementalDamageTakenPct, .05);
  const meter = {parts:{physical:0,fire:0,cold:0,lightning:0,chaos:0}};
  state.enemy[dummyMeter] = meter;
  const shares = {};
  near(strike(state, state.enemy, 150, {physical:1,fire:2,cold:3,lightning:4,chaos:5}, null, stats, shares), 184.5);
  for (const [type, expected] of Object.entries({physical:12,fire:25,cold:37.5,lightning:50,chaos:60})) {
    near(meter.parts[type], expected);
    near(shares[type + 'Share'], expected / 184.5);
  }
  delete state.enemy[dummyMeter];
  for (const type of ['fire','cold','lightning']) near(outgoing(state, state.enemy, 100, {[type]:1}, null, stats), 125);
  near(outgoing(state, state.enemy, 100, {physical:1}, null, stats), 120);
  near(outgoing(state, state.enemy, 100, {chaos:1}, null, stats), 120);
  for (const kind of ['ignite','burn']) near(outgoing(state, state.enemy, 100, null, kind, stats), 125);
  for (const kind of ['bleed','poison','decay']) near(outgoing(state, state.enemy, 100, null, kind, stats), 120);

  const hit = hitOnce(state);
  near(hit.mitigated, hit.raw * 1.25);
  state.enemy.shockTime = 0;
  state.enemy.frozen = 1;
  near(getStats(state).enemyElementalDamageTakenPct, .05);
  near(outgoing(state, state.enemy, 100, null, 'ignite', getStats(state)), 105);
  state.enemy.frozen = 0;
  assert.equal(getStats(state).enemyElementalDamageTakenPct, undefined);
});

test('automatic ignite and bleed ticks share the same additive Shock and elemental damage taken calculation', () => {
  const state = encounter('witch', [32455], 'frost');
  Object.assign(state.enemy, {shock:.2,shockTime:4,ailments:[
    {kind:'ignite',remaining:2,rate:100}, {kind:'bleed',remaining:2,rate:100},
  ]});
  state.stunTimer = 1;
  const before = state.enemy.hp;
  advanceGame(state, .25);
  near(before - state.enemy.hp, 25 * 1.25 + 25 * 1.2);
  near(state.lastDot.raw, 25);
  near(state.lastDot.mitigated, 30);
});

test('automatic trigger follow-ups receive Shock and Storm Weaver through the shared outgoing entry', () => {
  const state = encounter('witch', [32455], 'frost');
  grantMechanicGem(state, 'trigger', 'period');
  assert.deepEqual(state.triggers.active, ['period']);
  const control = structuredClone(state);
  Object.assign(state.enemy, {shock:.2,shockTime:4});
  Object.assign(control.enemy, {shock:0,shockTime:0});
  state.stunTimer = control.stunTimer = 1;
  state.elapsed = control.elapsed = 2.75;
  advanceGame(control, .25);
  advanceGame(state, .25);
  assert.equal(state.triggers.counts.period, 1);
  assert.equal(control.triggers.counts.period, 1);
  near(state.enemy.directDamage, control.enemy.directDamage * 1.25);
});

// Trap/mine rune supports are user-deferred; the totem case covers the
// shared outgoing entry for automatic ally damage.
for (const [type,id,field] of [['ally','totem','allies']]) {
  test(`automatic ${id} damage receives Shock and Storm Weaver through the shared outgoing entry`, () => {
    const state = encounter('witch', [32455], 'frost');
    grantMechanicGem(state, type, id);
    assert.equal(state[field].mode, id);
    const control = structuredClone(state);
    Object.assign(state.enemy, {shock:.2,shockTime:6});
    Object.assign(control.enemy, {shock:0,shockTime:0});
    state.stunTimer = control.stunTimer = 10;
    for (let tick = 0; tick < 24 && !state[field].hits; tick++) {
      advanceGame(control, .25);
      advanceGame(state, .25);
    }
    assert.ok(state[field].hits > 0);
    assert.equal(state[field].hits, control[field].hits);
    near(state[field].damage, control[field].damage * 1.25);
  });
}

test('automatic retaliation receives one Shock multiplier while physical waves ignore elemental damage taken', () => {
  const state = encounter('duelist', [32455], 'cleave');
  const shield = generateItem(state, 1, 'normal', 'offhand');
  const sword = generateItem(state,1,'normal','weapon','sword');
  state.inventory.push(sword);
  act(state,'equip',{id:sword.id,slot:'weapon'});
  state.inventory.push(shield);
  act(state, 'equip', {id:shield.id,slot:'offhand'});
  act(state, 'retaliation', {id:'eviscerate'});
  const control = structuredClone(state);
  Object.assign(state.enemy, {shock:.2,shockTime:4});
  Object.assign(control.enemy, {shock:0,shockTime:0});
  utilityHit(state, getStats(state), true);
  utilityHit(control, getStats(control), true);
  for (let tick = 0; tick < 8 && !state.utility.casts; tick++) {
    advanceGame(control, .25);
    advanceGame(state, .25);
  }
  assert.equal(state.utility.casts, 1);
  assert.equal(control.utility.casts, 1);
  near(getStats(state).enemyElementalDamageTakenPct, .05);
  near(state.utility.damage, control.utility.damage * 1.2);
});
