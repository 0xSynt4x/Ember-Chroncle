import test from 'node:test';
import assert from 'node:assert/strict';
import { conversionPlan, convertHit, resolveConversions } from '../src/combat/conversion.mjs';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('conversion preserves totals and tracks original component through multi-hop edges', () => {
  const result = resolveConversions({
    parts: { physical: 100 },
    conversions: [
      { from: 'physical', to: 'lightning', amount: .5, source: 'skill' },
      { from: 'lightning', to: 'cold', amount: .4, source: 'support' },
      { from: 'cold', to: 'fire', amount: .5, source: 'support' },
    ],
  });
  near(result.parts.physical, 50);
  near(result.parts.lightning, 30);
  near(result.parts.cold, 10);
  near(result.parts.fire, 10);
  near(Object.values(result.parts).reduce((a, b) => a + b, 0), 100);
  near(result.sources.fire.physical, 10);
  assert.deepEqual(result.steps.map(step => step.source), ['skill', 'support', 'support']);
});

test('skill and support edges are kept in explicit priority order', () => {
  const conversions = conversionPlan({ skill: { chaos: .6 }, supports: [{ from: 'physical', to: 'lightning', amount: .5 }] });
  assert.deepEqual(conversions.map(edge => edge.source), ['skill', 'support']);
  const result = resolveConversions({ parts: { physical: 100 }, conversions });
  // Skill conversion fills first; the global 50% shares only the
  // remaining 40% capacity (PoB priority), leaving no physical.
  near(result.parts.chaos, 60);
  near(result.parts.lightning, 40);
  near(result.parts.physical, 0);
});

test('parallel skill shares preserve legacy amounts and yield separate full paths', () => {
  const conversions = conversionPlan({ skill: { cold: .3, lightning: .5 } });
  const result = resolveConversions({ parts: { physical: 100 }, conversions });
  near(result.parts.cold, 30);
  near(result.parts.lightning, 50);
  near(result.parts.physical, 20);
  assert.deepEqual(result.packets.map(packet => packet.path), [['physical'], ['physical', 'lightning'], ['physical', 'cold']]);
});

test('gained-as-extra duplicates the stage amount with full path', () => {
  const result = resolveConversions({
    parts: { physical: 100 },
    conversions: [{ from: 'physical', to: 'lightning', amount: .5 }],
    gained: [{ from: 'physical', to: 'fire', amount: .4, source: 'added-fire' }],
  });
  near(result.parts.physical, 50);
  near(result.parts.lightning, 50);
  near(result.parts.fire, 40);
  near(Object.values(result.parts).reduce((a, b) => a + b, 0), 140);
  near(result.sources.fire.physical, 40);
  assert.equal(result.steps.filter(step => step.kind === 'gain').length, 1);
});

test('conversion caps each edge, ignores invalid edges and leaves non-source damage alone', () => {
  const result = resolveConversions({
    parts: { physical: 25, fire: 8 },
    conversions: [
      { from: 'physical', to: 'cold', amount: 4 },
      { from: 'fire', to: 'lightning', amount: 1 },
      { from: 'cold', to: 'cold', amount: 1 },
      { from: 'nope', to: 'chaos', amount: 1 },
    ],
  });
  near(result.parts.physical, 0);
  near(result.parts.cold, 25);
  near(result.parts.lightning, 0);
  near(result.parts.fire, 8);
  near(Object.values(result.parts).reduce((a, b) => a + b, 0), 33);
});

test('ordered chain supports physical to lightning to cold to fire to chaos', () => {
  const result = resolveConversions({
    parts: { physical: 100 },
    conversions: [
      { from: 'physical', to: 'lightning', amount: .5 },
      { from: 'lightning', to: 'cold', amount: 1 },
      { from: 'cold', to: 'fire', amount: 1 },
      { from: 'fire', to: 'chaos', amount: 1 },
    ],
  });
  assert.deepEqual(result.packets, [{ path: ['physical'], amount: 50 }, { path: ['physical', 'lightning', 'cold', 'fire', 'chaos'], amount: 50 }]);
});

test('convertHit applies source and destination increases plus MORE and suppression', () => {
  const result = convertHit({
    physicalBase: 100,
    skill: { tags: ['近战'], effects: { convert: { lightning: .5 } } },
    support: { increased: { physical: .2, lightning: .1, melee: .3 }, more: { physical: 1.5, elemental: 2, lightning: 1.2, melee: 1.1 }, moreTyped: { lightning: 1.25 } },
    globalIncrease: 1.4,
  });
  // Unconverted physical: (.5 * 1.4 global + .2 source) × 1.5 physical × 1.1 melee.
  near(result.parts.physical, 50 * 1.6 * 1.5 * 1.1);
  // Converted lightning keeps physical increase, then gets lightning and elemental increases.
  near(result.parts.lightning, 50 * (1.4 + .2 + .1) * 1.5 * 2 * 1.2 * 1.1 * 1.25);
  const suppressed = convertHit({ physicalBase: 10, fireBase: 4, skill: {}, support: { brutality: 1, voidManip: 0 } });
  assert.equal(suppressed.parts.fire, 0);
  assert.equal(suppressed.parts.physical, 10);
});

test('optional talent conversions and extra gain fields preserve terminal packets', () => {
  const result = convertHit({
    physicalBase: 100,
    skill: {},
    support: {},
    result: { physToLightning: .5, lightningToCold: 1, coldToFire: 1, elementToChaos: 1, extraPhysFire: .2, extraElementChaos: .5 },
  });
  near(result.parts.physical, 50);
  // The gained fire packet converts onward to chaos like any packet;
  // each element stage also gains 50% as extra chaos, and same-stage
  // conversion over 100% (cold->fire 100% + cold->chaos 100%) scales
  // proportionally instead of eating the remainder in order.
  near(result.parts.fire, 0);
  near(result.parts.chaos, 123.75);
  assert.ok(result.packets.some(packet => packet.path.join('/') === 'physical/lightning/cold/fire/chaos'));
  assert.ok(result.packets.some(packet => packet.path.join('/') === 'physical/fire/chaos'));
});

test('elemental gain uses the full fire base at every conversion percentage', () => {
  for (const share of [0, .15, .45, 1]) {
    const hit = convertHit({fireBase:100, result:{fireToChaos:share, extraElementChaos:.2}});
    near(hit.parts.fire, 100 * (1 - share));
    near(hit.parts.chaos, 100 * share + 20);
    assert.deepEqual(hit.basePackets.filter(packet => packet.gain), [
      {path:['fire', 'chaos'], amount:20, gain:true},
    ]);
  }
});

test('elemental gain counts each stage once across split paths and retains its own modifiers', () => {
  const hit = convertHit({
    lightningBase:100, coldBase:20, chaosBase:7,
    result:{lightningToCold:.6, coldToFire:.5, elementToChaos:1, extraElementChaos:.2, firePct:1},
  });
  const gains = hit.basePackets.filter(packet => packet.gain);
  assert.deepEqual(gains.map(packet => [packet.path.join('/'), packet.amount]), [
    ['lightning/chaos', 20], ['cold/chaos', 4], ['lightning/cold/chaos', 7.5],
    ['cold/fire/chaos', 4 / 3], ['lightning/cold/fire/chaos', 2.5],
  ]);
  // Same-stage conversion over 100% scales proportionally (lightning
  // 60% to cold + 100% to chaos -> 37.5/62.5); fire increases apply to
  // packets whose path visited fire (19.17 converted + 3.83 gained).
  near(hit.parts.chaos, 185 + 1 / 3);
  assert.equal(hit.parts.lightning + hit.parts.cold + hit.parts.fire, 0);
});

test('fire increase inherits through fire to chaos and negative increased damage is retained', () => {
  const converted = convertHit({
    fireBase: 10,
    skill: {},
    support: {},
    result: { elementToChaos: 1, firePct: .5 },
  });
  near(converted.parts.chaos, 15);
  const reduced = convertHit({ physicalBase: 10, skill: {}, support: { increased: { physical: -.25 } }, globalIncrease: 1 });
  near(reduced.parts.physical, 7.5);
});
