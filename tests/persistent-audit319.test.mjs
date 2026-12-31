import test from 'node:test';
import assert from 'node:assert/strict';
import {resolvePobPersistentAuraGem} from '../src/skills/pob-persistent-effect-rules.mjs';
import {bannerAura, placedBannerEffect} from '../src/skills/trap-mine-banner.mjs';

// Merge-audit gaps on top of integrate-persistent-319: banner aura
// 3.19 rows (was reading post-3.19 field names, aura settled zero).
test('aura added damage scales by PoB effectiveness, not raw coefficient', () => {
  const anger = resolvePobPersistentAuraGem('pob-anger', 20, 0);
  assert.ok(anger.stats.fireMin > 50, `anger fireMin ${anger.stats.fireMin}`);
  assert.ok(anger.stats.fireMax > anger.stats.fireMin);
  const wrath = resolvePobPersistentAuraGem('pob-wrath', 20, 0);
  assert.ok(wrath.stats.attackLightningMax > 50);
  assert.equal(wrath.stats.spellLightningMorePct, .21);
  const ice = resolvePobPersistentAuraGem('pob-herald-of-ice', 20, 20);
  assert.ok(ice.stats.attackColdMin > 10);
  assert.equal(ice.stats.coldPct, .15); // quality typed damage
});

test('banner aura reads 3.19 rows', () => {
  const war = bannerAura('pob-war-banner', 20, 20);
  assert.equal(war.accuracyPct, .21);
  assert.equal(war.physicalTakenPct, .11);
  assert.equal(war.qualityEffectPct, .1);
  const dread = bannerAura('pob-dread-banner', 20, 0);
  assert.equal(dread.impaleChancePct, .2);
  assert.equal(dread.impaleEffectPct, .19);
  const defiance = bannerAura('pob-defiance-banner', 20, 0);
  assert.equal(defiance.armourEvasionPct, .24);
  assert.equal(defiance.enemyCritLessPct, .4);
  const placed = placedBannerEffect({id: 'pob-war-banner', level: 20, quality: 0, valour: 50}, {});
  assert.ok(Math.abs(placed.physicalTakenPct - .165) < 1e-9); // +50% effect at 50 stages
});

