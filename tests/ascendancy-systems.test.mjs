import test from 'node:test';
import assert from 'node:assert/strict';
import {newAscSys, ascSystemStats, tickAscSystems, ascOnSkillUse, ascOnHit,
  ascOnPlayerHit, sentinelBaseLife} from '../src/game/ascendancy-systems.mjs';
import {ascLineStats, ascNodeExtraStats} from '../src/game/ascendancy-effects.mjs';

const state = (elapsed = 0, level = 80) => ({elapsed, level, recent: {}, flasks: [], ascSys: newAscSys()});
const rng = v => () => v;

test('tailwind is 8% action speed scaled by gale force, no evasion stand-in', () => {
  const s = state();
  assert.deepEqual(ascSystemStats(s, {tailwind: 1}), {actionSpeedPct: .08});
  s.ascSys.gale = 10;
  const out = ascSystemStats(s, {galeForce: 1, tailwindPerGale: .1, galeLessPerStack: .04});
  assert.equal(out.actionSpeedPct, .16);
  assert.equal(out.lessDamageTaken, .4);
  assert.equal(out.evasion, undefined);
  ascOnPlayerHit(s, {galeLoseOnHit: 1}, false);
  assert.equal(s.ascSys.gale, 0);
});

test('barkskin gains 1 per second only when not hit by an attack recently', () => {
  const s = state(100);
  tickAscSystems(s, {barkskin: 1}, 1, rng(0));
  assert.equal(s.ascSys.bark, 1);
  ascOnPlayerHit(s, {barkskin: 1}, false);
  assert.equal(s.ascSys.bark, 0);
  s.elapsed += 2; tickAscSystems(s, {barkskin: 1}, 1, rng(0));
  assert.equal(s.ascSys.bark, 0);
  s.elapsed += 2; tickAscSystems(s, {barkskin: 1}, 1, rng(0));
  assert.equal(s.ascSys.bark, 1);
  // Lesson of the Seasons: spell hit loses bark, suppression per missing.
  ascOnPlayerHit(s, {barkskin: 1, barkLoseOnSpellHit: 1}, true);
  assert.equal(s.ascSys.bark, 0);
  assert.equal(ascSystemStats(s, {barkskin: 1, barkSuppressPerMissing: .03}).suppressedDamagePrevented, .3);
});

test('fanaticism grants cast speed, area and cost reduction, not damage', () => {
  const s = state(10);
  s.ascSys.fanaticUntil = 15;
  assert.deepEqual(ascSystemStats(s, {fanaticism: 1}),
    {castSpeed: .75, areaOfEffectPct: .75, manaDiscount: .75});
  // 1 base + 3 bonus charges, one per second while attacking.
  const t = state(0);
  for (let i = 0; i < 4; i++) { t.recent.hitEnemy = t.elapsed; tickAscSystems(t, {fanaticism: 1, fanaticGainPerSecond: 1, fanaticLoseOnMax: 1, fanaticMaxBonus: 3, fanaticDuration: 5}, 1, rng(0)); t.elapsed += 1; }
  assert.equal(t.ascSys.fanatic, 0);
  assert.equal(t.ascSys.fanaticUntil, 3 + 5);
});

test('unbound needs 100 fury from elemental ailments, throttled per type', () => {
  const s = state(0);
  const enemy = {ailments: [{kind: 'ignite', remaining: 2}], chillTime: 2, shockTime: 0, frozen: 0};
  const flags = {unboundAvatar: 1, unboundMoreElemental: 1, unboundAilments: 1};
  ascOnHit(s, flags, enemy);
  assert.equal(s.ascSys.unboundFury, 2);
  ascOnHit(s, flags, enemy); // same instant: throttled
  assert.equal(s.ascSys.unboundFury, 2);
  s.ascSys.unboundFury = 99; s.elapsed = 1;
  ascOnHit(s, flags, enemy);
  assert.equal(s.ascSys.unboundFury, 0);
  assert.equal(s.ascSys.unboundUntil, 11);
  const out = ascSystemStats(s, flags);
  assert.equal(out.moreDamagePct, 1);
  assert.equal(out.freezeChance, 1);
  // No ailment on the enemy: no fury.
  const t = state(0);
  ascOnHit(t, flags, {ailments: [], chillTime: 0, shockTime: 0, frozen: 0});
  assert.equal(t.ascSys.unboundFury, 0);
});

test('shrine pool uses PoB regular shrine values on a 10 second cycle', () => {
  const s = state(0);
  tickAscSystems(s, {shrine: 1}, 10, rng(0)); // acceleration
  assert.deepEqual(ascSystemStats(s, {shrine: 1}), {actionSpeedPct: .5, projectileSpeedPct: .8});
  const t = state(0);
  tickAscSystems(t, {shrine: 1}, 10, rng(.999)); // resonating
  assert.deepEqual(ascSystemStats(t, {shrine: 1, shrineEffectPct: .1}),
    {maxPowerCharges: 1.1, maxFrenzyCharges: 1.1, maxEnduranceCharges: 1.1});
});

test('banner valour is capped at 50 and never auto-generated', () => {
  const s = state(0);
  s.ascSys.valour = 80;
  tickAscSystems(s, {banner: 1}, 10, rng(0));
  assert.equal(s.ascSys.valour, 50);
  assert.equal(s.ascSys.bannerUntil, 0);
  s.ascSys.bannerValour = 50; s.ascSys.bannerUntil = 10;
  assert.equal(ascSystemStats(s, {banner: 1, bannerRegenPerValour: .001}).lifeRegenPct, .05);
});

test('hallowing flame is 25% phys as extra fire per stack for 6 seconds', () => {
  const s = state(0);
  ascOnHit(s, {hallowingFlame: 1, hallowingLimit: 1}, {});
  ascOnHit(s, {hallowingFlame: 1, hallowingLimit: 1}, {});
  ascOnHit(s, {hallowingFlame: 1, hallowingLimit: 1}, {});
  assert.equal(s.ascSys.hallow, 2);
  assert.equal(s.ascSys.hallowBuffUntil, 6);
  assert.equal(ascSystemStats(s, {hallowingFlame: 1, hallowMagnitudePct: .2}).extraPhysFire, .6);
});

test('sentinel life follows the ally life table times 12, level capped at 85', () => {
  assert.equal(sentinelBaseLife(1), 180);
  assert.equal(sentinelBaseLife(85), 38832);
  assert.equal(sentinelBaseLife(100), 38832);
  const s = state(0, 85);
  tickAscSystems(s, {sentinel: 1}, .25, rng(0));
  assert.equal(s.ascSys.sentinelHp, 38832);
  s.ascSys.sentinelHp = 0;
  tickAscSystems(s, {sentinel: 1}, .25, rng(0));
  assert.equal(s.ascSys.sentinelHp, 0); // no invented refill
});

test('mirage and tincture grant no generic damage stand-in', () => {
  const s = state(0);
  s.ascSys.mirageUntil = 99; s.ascSys.tinctureUntil = 99;
  assert.deepEqual(ascSystemStats(s, {mirageLimit: 2, tinctureLimit: 1}), {});
  ascOnSkillUse(s, {mirageLimit: 2});
  assert.equal(s.ascSys.mirageUntil, 99);
});

test('master distiller consumes 3 charges per named flask type only', () => {
  const s = state(0);
  s.flasks = [
    {flask: {baseId: 'diamond'}, charges: 10},
    {flask: {baseId: 'amethyst'}, charges: 2},
    {flask: {baseId: 'life'}, charges: 30},
  ];
  const flags = {flaskDistiller: 1, distillerCritPct: 2.5, distillerPenetration: .25, distillerExtraChaos: .37};
  ascOnSkillUse(s, flags);
  assert.equal(s.flasks[0].charges, 7);
  assert.equal(s.flasks[1].charges, 2);
  assert.equal(s.flasks[2].charges, 30);
  assert.deepEqual(ascSystemStats(s, flags), {critChancePct: 2.5});
  s.flasks[1].charges = 3;
  ascOnSkillUse(s, flags);
  assert.deepEqual(ascSystemStats(s, flags), {critChancePct: 2.5, extraPhysChaos: .37});
});

test('effect rules parse magnitudes from node text', () => {
  assert.deepEqual(ascLineStats('15% increased Mirage Archer Duration'), {mirageDurationPct: .15});
  assert.deepEqual(ascLineStats('+2 to maximum number of Summoned Mirage Archers'), {mirageLimit: 2});
  assert.deepEqual(ascLineStats('Prevent +3% of Suppressed Spell Damage per Bark below maximum'),
    {barkSuppressPerMissing: .03});
  assert.deepEqual(ascLineStats('Tincture Effects Linger on you for 0.5 seconds per Mana Burn on you when the Tincture was deactivated, up to a maximum of 6 seconds'),
    {tinctureLingerPerBurn: .5, tinctureLingerMax: 6});
  assert.deepEqual(ascLineStats('If Amethyst Flask Charges are consumed, 37% of Physical Damage as Extra Chaos Damage'),
    {distillerExtraChaos: .37});
  // Two stat lines packed into one entry both land.
  const gathering = ascNodeExtraStats({unsupported: [
    'Gain 1 Gale Force when you use a Skill\n10% increased Effect of Tailwind on you per Gale Force',
    'You and nearby Allies have Tailwind']});
  assert.deepEqual(gathering.stats, {galeForce: 1, tailwindPerGale: .1, tailwind: 1});
});
