import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {pobActiveEncounter} from '../src/skills/pob-runtime-skills.mjs';
import {projectileRules, channelLimit} from '../src/skills/pob-active-segments.mjs';

const byEffect = new Map(POB_ACTIVE_GEMS.map(gem => [gem.effectId, gem.id]));
const fixture = {
  weapon:{physical:{min:80, max:120}}, weaponIntervalSeconds:1,
  shield:{armour:150, evasion:75}, corpseLife:1000, steelAmmo:4, shockPct:20,
};
const run = (effect, options = {}) => pobActiveEncounter(byEffect.get(effect), {...fixture, ...options});
const scopes = action => action.segments.map(segment => segment.targetScope);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('native additional arrows enter projectileRules on top of the base arrow', () => {
  const source = {effectId:'SplitArrow', skillTypes:['Attack', 'Projectile'], flags:[], origin:'weapon',
    stats:{base_number_of_additional_arrows:8}};
  assert.equal(projectileRules(source, {}).projectiles, 9);
  assert.equal(projectileRules(source, {}).additionalArrows, 8);
  assert.equal(projectileRules(source, {additionalProjectiles:2}).projectiles, 11);
  // Fixed projectile count blocks external additions, not the native arrows.
  const fixed = {...source, flags:['modifiers_to_projectile_count_do_not_apply']};
  assert.equal(projectileRules(fixed, {additionalProjectiles:2}).projectiles, 9);

  assert.equal(run('SplitArrow', {level:20}).topology.projectiles, 9);
  assert.equal(run('SplitArrow', {level:20}).segments.length, 9);
  assert.equal(run('RainOfArrows', {level:20}).topology.projectiles, 22);
  assert.equal(run('BlastRain').topology.projectiles, 6);
  assert.equal(run('ToxicRain').topology.projectiles, 5);
  assert.equal(run('GalvanicArrow').topology.projectiles, 3);
  const vaalRain = run('VaalRainOfArrows');
  assert.equal(vaalRain.topology.projectiles, 28);
  assert.equal(vaalRain.segments.length, 28 * 5);
});

test('multi-projectile, chain and split segments are first leader, rest distinct', () => {
  assert.deepEqual(scopes(run('SplitArrow', {level:20})), ['leader', ...Array(8).fill('distinct')]);
  assert.deepEqual(scopes(run('RainOfArrows', {level:20})), ['leader', ...Array(21).fill('distinct')]);
  assert.deepEqual(scopes(run('Spark', {level:20})), ['leader', ...Array(7).fill('distinct')]);
  const arc = run('Arc');
  assert.equal(arc.segments[0].targetScope, 'leader');
  assert.ok(arc.segments.slice(1).every(segment => segment.part === 'chain' && segment.targetScope === 'distinct'));
  const split = run('SplitArrowAltX', {additionalProjectiles:2});
  assert.deepEqual(scopes(split), ['leader', ...Array(5).fill('distinct')]);
  assert.ok(split.segments.slice(1).every(segment => segment.part === 'split'));
  // Toxic Rain pods and the Galvanic Arrow cone are pack area hits.
  const toxic = run('ToxicRain');
  assert.ok(toxic.segments.filter(s => s.part === 'pod-burst').every(s => s.targetScope === 'pack'));
  assert.equal(run('GalvanicArrow').segments.at(-1).targetScope, 'pack');
  // Melee projectiles that travel past the melee target are all distinct;
  // Molten Strike balls may repeatedly hit it.
  const strike = run('LightningStrike');
  assert.equal(strike.segments[0].targetScope, 'leader');
  assert.ok(strike.segments.slice(1).every(s => s.targetScope === 'distinct'));
  assert.ok(scopes(run('MoltenStrike')).every(scope => scope === 'leader'));
});

test('explicitly same-target-repeatable volleys stay leader', () => {
  assert.ok(scopes(run('Barrage')).every(scope => scope === 'leader'));
  assert.ok(scopes(run('LancingSteel')).every(scope => scope === 'leader'));
  const spectral = run('SpectralThrow');
  assert.deepEqual(spectral.segments.map(s => [s.part, s.targetScope]),
    [['projectile', 'leader'], ['return', 'leader']]);
});

test('Vaal Flameblast is a single full-stage explosion, not five explosions', () => {
  const action = run('VaalFlameblast', {level:20, quality:20});
  assert.equal(action.segments.length, 1);
  assert.equal(action.segments[0].part, 'explosion');
  assert.equal(action.segments[0].stage, 15);
  assert.equal(action.segments[0].targetScope, 'pack');
  close(action.segments[0].hitMore, 31); // 200% more per stage x 15
  close(action.segments[0].ailmentMore, 17.5); // 110% more per stage x 15
});

test('Firestorm initial meteor is empowered and aimed at the leader, the rest rain on the pack', () => {
  const action = run('Firestorm', {level:20});
  assert.equal(action.segments.length, 10);
  close(action.segments[0].hitMore, 4.25); // firestorm_initial_impact_damage_+%_final 325
  assert.equal(action.segments[0].targetScope, 'leader');
  assert.ok(action.segments.slice(1).every(s => s.hitMore === 1 && s.targetScope === 'pack'));
});

test('Frost Bomb consumes frost_bomb_damage_+%_final_per_100ms_duration', () => {
  const action = run('FrostBomb', {level:20});
  assert.equal(action.segments.length, 1);
  assert.equal(action.segments[0].targetScope, 'pack');
  close(action.segments[0].hitMore, 1.8); // 4% more x 20 (2s duration)
  close(action.segments[0].ailmentMore, 1.8);
  const longer = run('FrostBomb', {level:20, durationMultiplier:2});
  close(longer.segments[0].hitMore, 2.6); // 4% more x 40 (4s duration)
});

test('Eye of Winter has a leader main projectile plus distinct shards', () => {
  const action = run('EyeOfWinter', {level:20});
  assert.equal(action.segments.length, 9);
  assert.equal(action.segments[0].part, 'projectile');
  assert.equal(action.segments[0].targetScope, 'leader');
  assert.ok(action.segments.slice(1).every(s => s.part === 'shard' && s.targetScope === 'distinct'));
  const extra = run('EyeOfWinter', {level:20, additionalProjectiles:2});
  assert.equal(extra.segments.filter(s => s.part === 'projectile').length, 1);
  assert.equal(extra.segments.filter(s => s.part === 'shard').length, 10);
  assert.ok(extra.segments.slice(1).every(s => s.targetScope === 'distinct'));
});

test('Blade Flurry caps at 6 stages and releases one leader hit per stage', () => {
  assert.equal(channelLimit({effectId:'BladeFlurry', stats:{}}), 6);
  assert.equal(channelLimit({effectId:'VaalBladeFlurry', stats:{}}), 6);
  let state = {};
  const ticks = [];
  for (let i = 0; i < 8; i++) {
    const action = run('BladeFlurry', {state});
    ticks.push(action);
    state = JSON.parse(JSON.stringify(action.state));
  }
  assert.equal(ticks.at(-1).channel.limit, 6);
  assert.equal(ticks.at(-1).channel.stage, 6);
  assert.ok(ticks.every(action => action.segments.length === 1 && action.segments[0].targetScope === 'leader'));
  const release = run('BladeFlurry', {state, release:true});
  assert.equal(release.segments.length, 6);
  assert.ok(release.segments.every(s => s.part === 'release' && s.targetScope === 'leader'));
  // 3.19 gem data: charged_attack_damage_per_stack_+%_final 20, no
  // max-stage stat on the base gem, so 6 stages scale to 2.2x.
  assert.ok(release.segments.every(s => Math.abs(s.hitMore - 2.2) < 1e-9));
  const vaalRelease = run('VaalBladeFlurry', {quality:20, state:{stage:3, tick:3}, release:true});
  assert.equal(vaalRelease.segments.length, 1);
  assert.equal(vaalRelease.segments[0].targetScope, 'leader');
});

test('every segment of representative skills carries a valid targetScope', () => {
  const effects = ['Arc', 'Spark', 'SplitArrow', 'RainOfArrows', 'Barrage', 'MoltenStrike',
    'LightningStrike', 'FrostBlades', 'EyeOfWinter', 'Firestorm', 'VaalFlameblast', 'FrostBomb',
    'ShockNova', 'Earthquake', 'DetonateDead', 'VolatileDead', 'BladeVortex', 'BallLightning',
    'TornadoShot', 'KineticBlast', 'IceShot', 'Cremation', 'GlacialCascade', 'SpectralShieldThrow'];
  for (const effect of effects) {
    const action = run(effect, {level:20, shatter:true});
    assert.ok(action.segments.length, effect);
    for (const segment of action.segments) {
      assert.ok(['leader', 'pack', 'distinct'].includes(segment.targetScope),
        `${effect} ${segment.part} scope ${segment.targetScope}`);
    }
  }
});
