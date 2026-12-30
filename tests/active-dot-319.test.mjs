import test from 'node:test';
import assert from 'node:assert/strict';
import {pobActiveEncounter} from '../src/skills/pob-active-damage.mjs';

const run = (id, options = {}) => pobActiveEncounter(id, {
  level:20, maxLife:1000, maxEnergyShield:200, maxMana:800, ...options,
});
const close = (actual, expected) => assert.ok(Number.isFinite(actual)
  && Math.abs(actual - expected) < 1e-9 * Math.max(1, Math.abs(expected)),
  'expected ' + expected + ', got ' + actual);

test('Righteous Fire, Vaal Righteous Fire and Plague Bearer skip the placeholder per-minute row', () => {
  const rf = run('pob-righteous-fire');
  assert.equal(rf.dots.length, 1);
  assert.equal(rf.dots[0].levelStat, 'base_righteous_fire_%_of_max_life_to_deal_to_nearby_per_minute');
  close(rf.dots[0].rate, (1000 * 2100 + 200 * 2100) / 6000);
  assert.equal(rf.dots[0].duration, null);
  assert.equal(rf.events[0].kind, 'self-burn');
  assert.equal(run('pob-righteous-fire', {life:1}).dots.length, 0);

  const alt = run('pob-righteous-fire-alt-x');
  assert.equal(alt.dots.length, 1);
  close(alt.dots[0].rate, 800 * 4200 / 6000);

  const vaal = run('pob-vaal-righteous-fire');
  assert.equal(vaal.dots.length, 1);
  assert.equal(vaal.dots[0].levelStat, 'vaal_righteous_fire_life_and_es_%_as_damage_per_second');
  close(vaal.dots[0].rate, 1200 * 0.6 * 158 / 100);
  assert.equal(vaal.dots[0].duration, 4);

  const plague = run('pob-plague-bearer', {inflictedPoison:1000, infect:true});
  assert.equal(plague.dots.length, 1);
  assert.equal(plague.dots[0].type, 'chaos');
});

test('Corrupting Fever applies one layer without onHit and keeps the buff event', () => {
  const buff = run('pob-corrupting-fever');
  assert.equal(buff.dots.length, 1);
  assert.equal(buff.dots[0].maxStacks, 10);
  assert.equal(buff.dots[0].duration, 1);
  assert.equal(buff.dots[0].onHitApplication, false);
  assert.equal(buff.events[0].kind, 'on-hit-buff');
  assert.equal(buff.events[0].duration, 6);

  const hit = run('pob-corrupting-fever', {onHit:true});
  assert.equal(hit.dots.length, 1);
  assert.equal(hit.dots[0].onHitApplication, true);
  assert.equal(hit.events.some(event => event.kind === 'on-hit-buff'), false);
  close(hit.dots[0].rate, buff.dots[0].rate);
});

test('Flame Wall emits only the secondary debuff and keeps projectile added fire', () => {
  const wall = run('pob-flame-wall');
  assert.equal(wall.dots.length, 1);
  assert.equal(wall.dots[0].levelStat, 'secondary_base_fire_damage_to_deal_per_minute');
  close(wall.dots[0].rate, 135982 / 60);
  assert.equal(wall.dots[0].duration, 2);
  const event = wall.events.find(entry => entry.kind === 'projectile-added-fire');
  assert.deepEqual({minimum:event.minimum, maximum:event.maximum, duration:event.duration},
    {minimum:78, maximum:117, duration:4.9});
  assert.deepEqual(wall.dots[0].projectileAddedFire,
    {minimum:78, maximum:117, duration:4.9});
});

test('Plague Bearer counts only inflicted-poison increments and releases at cap or on infect', () => {
  let action = run('pob-plague-bearer', {inflictedPoison:1000});
  assert.equal(action.dots.length, 0);
  assert.equal(action.state.plague, 400);
  assert.equal(action.state.plagueCountedPoison, 1000);
  assert.equal(action.events[0].kind, 'incubating');
  assert.equal(action.events[0].cap, 1000000);

  // The same cumulative total must not be counted again.
  action = run('pob-plague-bearer', {inflictedPoison:1000, state:action.state});
  assert.equal(action.state.plague, 400);

  // Only the rise above the watermark is new poison.
  action = run('pob-plague-bearer', {inflictedPoison:1500, state:action.state});
  assert.equal(action.state.plague, 600);
  assert.equal(action.state.plagueCountedPoison, 1500);

  // A drop resets the cycle: the current total counts from zero.
  action = run('pob-plague-bearer', {inflictedPoison:300, state:action.state});
  assert.equal(action.state.plague, 720);
  assert.equal(action.state.plagueCountedPoison, 300);

  // Omitting the total leaves both stored plague and watermark untouched.
  action = run('pob-plague-bearer', {state:action.state});
  assert.equal(action.state.plague, 720);
  assert.equal(action.state.plagueCountedPoison, 300);
  assert.equal(action.dots.length, 0);

  // Below cap there is no automatic release; an explicit infect releases.
  const belowCap = run('pob-plague-bearer', {inflictedPoison:2000000});
  assert.equal(belowCap.dots.length, 0);
  assert.equal(belowCap.state.plague, 800000);
  const released = run('pob-plague-bearer',
    {inflictedPoison:2000000, infect:true, state:belowCap.state});
  assert.equal(released.dots.length, 1);
  close(released.dots[0].rate, 800000 * 12 / 100);
  close(released.dots[0].duration, 800000 / (800000 * 12 / 100));
  assert.equal(released.state.plague, 0);
  assert.equal(released.state.plagueCountedPoison, 2000000);

  // Reaching the cap releases without an explicit infect request.
  const full = run('pob-plague-bearer', {inflictedPoison:3000000});
  assert.equal(full.dots.length, 1);
  assert.equal(full.dots[0].stored, 1000000);
  close(full.dots[0].rate, 1000000 * 12 / 100);
  assert.equal(full.state.plague, 0);
});

test('Wintertide Brand stages while attached and loses them when detached', () => {
  const base = 15670 / 60;
  let action = run('pob-wintertide-brand');
  assert.equal(action.dots.length, 1);
  assert.equal(action.dots[0].stage, 1);
  assert.equal(action.dots[0].maxStages, 20);
  close(action.dots[0].rate, base * 1.2);
  assert.equal(action.dots[0].duration, 2);
  assert.equal(action.state.stage, 1);

  action = run('pob-wintertide-brand', {state:{stage:19}});
  assert.equal(action.dots[0].stage, 20);
  close(action.dots[0].rate, base * 5);
  action = run('pob-wintertide-brand', {state:action.state});
  assert.equal(action.dots[0].stage, 20);
  assert.equal(action.state.stage, 20);
  assert.equal(run('pob-wintertide-brand', {state:{stage:99}}).dots[0].stage, 20);

  const detached = run('pob-wintertide-brand', {state:{stage:5}, detached:true});
  assert.equal(detached.dots.length, 1);
  assert.equal(detached.dots[0].stage, 5);
  close(detached.dots[0].rate, base * 2);
  assert.equal(detached.dots[0].duration, 1);
  assert.equal(detached.state.stage, 0);
  assert.deepEqual(detached.events.find(event => event.kind === 'brand-detached'),
    {kind:'brand-detached', lostStages:5, duration:1});

  const empty = run('pob-wintertide-brand', {detached:true});
  assert.equal(empty.dots.length, 0);
  assert.equal(empty.state.stage, 0);
  assert.equal(run('pob-wintertide-brand', {state:detached.state}).dots[0].stage, 1);
});
