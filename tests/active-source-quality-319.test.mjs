import test from 'node:test';
import assert from 'node:assert/strict';
import {damageGems, activeSource, hitEffects, sourceConversions, sourceIncreasedDamage}
  from '../src/skills/pob-active-source.mjs';
import {buildHit} from '../src/skills/pob-active-hit.mjs';

const byEffect = new Map(damageGems.map(gem => [gem.effectId, gem]));
const source = (effect, options = {}) => activeSource(byEffect.get(effect), {level:20, quality:20, ...options});
const fx = (effect, context = {}, options = {}) => hitEffects(source(effect, options), context);
const close = (actual, expected, label = '') => assert.ok(Number.isFinite(actual)
  && Math.abs(actual - expected) < 1e-9, label + ' expected ' + expected + ', got ' + actual);

test('gem quality/level generic increased damage is exported as increased-pool fractions', () => {
  // damage_+% / typed / elemental / area / projectile quality stats, q20.
  close(source('HeavyStrike').increasedDamage.all, .2, 'damage_+%');
  close(source('HeavyStrike', {quality:0}).increasedDamage.all, 0, 'q0 has no bonus');
  close(source('MoltenStrike').increasedDamage.fire, .2, 'fire_damage_+%');
  close(source('IceShot').increasedDamage.cold, .2, 'cold_damage_+%');
  close(source('LightningTrap').increasedDamage.lightning, .2, 'lightning_damage_+%');
  close(source('EssenceDrain').increasedDamage.chaos, .2, 'chaos_damage_+%');
  close(source('BearTrap').increasedDamage.physical, .2, 'physical_damage_+%');
  close(source('ElementalHit').increasedDamage.elemental, .2, 'elemental_damage_+%');
  close(source('VaalDetonateDead').increasedDamage.area, .2, 'area_damage_+%');
  close(source('TornadoShot').increasedDamage.projectile, .2, 'projectile_damage_+%');
  close(source('Barrage').increasedDamage.projectile, .1, 'projectile 0.5/quality');
  close(source('RighteousFire').increasedDamage.burn, .2, 'burn_damage_+%');
  // Same object reaches hitEffects and buildHit for combat consumption,
  // with support.increased-compatible keys and zero defaults.
  const heavy = source('HeavyStrike');
  assert.equal(hitEffects(heavy, {}).sourceIncreasedDamage, heavy.increasedDamage);
  const hit = buildHit(heavy, {weapon:{physical:{min:80, max:120}}});
  assert.equal(hit.sourceIncreasedDamage, heavy.increasedDamage);
  assert.deepEqual(Object.keys(heavy.increasedDamage).sort(),
    ['all', 'area', 'attack', 'burn', 'chaos', 'cold', 'dot', 'elemental', 'fire',
      'lightning', 'melee', 'physical', 'projectile', 'spell'].sort());
  assert.deepEqual(sourceIncreasedDamage({stats:{}}), Object.fromEntries(
    Object.keys(heavy.increasedDamage).map(key => [key, 0])));
});

test('crit chance/multiplier quality and level stats reach the combat crit fields', () => {
  close(fx('CobraLash').criticalChanceIncrease, .3, 'Cobra Lash q20 crit chance');
  close(fx('CobraLash', {}, {quality:0}).criticalChanceIncrease, 0, 'Cobra Lash q0');
  // Dual Strike: 107% from level row + 20% quality; +10 multiplier quality.
  close(fx('DualStrike').criticalChanceIncrease, 1.27, 'Dual Strike crit chance');
  close(fx('DualStrike').criticalMultiplierBonus, .1, 'Dual Strike crit multiplier');
  close(fx('GlacialHammerAltX').criticalMultiplierBonus, .4, 'Glacial Hammer AltX q20');
  close(fx('LightningTendrilsAltX').criticalMultiplierBonus, .4, 'Tendrils AltX q20');
  close(fx('BladeTrap').criticalChanceIncrease, .3, 'Blade Trap q20');
  // Per-power-charge and conditional crit stats.
  close(fx('PowerSiphon', {charges:{power:3}}).criticalChanceIncrease, .6, 'per power charge');
  close(fx('PowerSiphon', {charges:{power:3}}).criticalMultiplierBonus, .3, 'multi per power');
  // Flat base crit chance from concoctions: 600 -> +6% base.
  close(fx('ExplosiveConcoction').criticalBaseChanceBonus, .06, 'additional base crit');
  close(fx('BladeFlurryAltX').criticalMultiplierBonusAtMaxStages, .4, 'Blade Flurry max stages');
  // Aliases survive segment stage-specific overrides of the plain fields.
  const cobra = fx('CobraLash');
  assert.equal(cobra.sourceCriticalChanceIncrease, cobra.criticalChanceIncrease);
  assert.equal(cobra.sourceCriticalMultiplierBonus, cobra.criticalMultiplierBonus);
});

test('ailment duration, effect, dot multiplier and faster quality stats are exported', () => {
  // Glacial Hammer: 35% cold ailment duration constant + 40% quality, 29% effect.
  close(fx('GlacialHammer').coldAilmentDurationIncreased, .75, 'cold ailment duration');
  close(fx('GlacialHammer').coldAilmentEffectIncreased, .29, 'cold ailment effect');
  close(fx('VaalArc').lightningAilmentDurationIncreased, 1.3, 'lightning ailment duration');
  close(fx('VaalArc').lightningAilmentEffectIncreased, 1, 'lightning ailment effect');
  close(fx('ShockNova').shockDurationIncreased, .4, 'shock duration quality');
  close(fx('ViperStrike').poisonDurationIncreased, .1, 'poison duration quality');
  close(fx('VenomGyre').poisonDurationIncreased, .2, 'poison duration quality 1/point');
  close(fx('PestilentStrike').poisonDotMultiplier, .1, 'poison dot multiplier quality');
  close(fx('PestilentStrike').poisonDurationMore, 1.3, 'poison duration more');
  close(fx('CobraLash').criticalPoisonDotMultiplier, .5, 'critical poison dot multiplier');
  close(fx('Puncture').bleedFaster, .1, 'faster bleed quality');
  // Puncture's bleed more uses its own stat name, not active_skill_*.
  close(fx('Puncture').bleedMore, 1.49, 'puncture_bleeding_damage_+%_final');
  close(fx('BurningArrowAltX').igniteMore, 1.2, 'ignite more quality');
  close(fx('ViperStrikeAltX').poisonMore, 3.4, 'poison more level+quality');
});

test('known stat names align with the 3.19-aligned repo data', () => {
  // Elemental Hit per-ailment bonus: flag form (10%) on the base gem,
  // stat form (10 + 5 quality) on AltX. Both scale hit and ailment.
  const weapon = {weapon:{physical:{min:80, max:120}}};
  const base = buildHit(source('ElementalHit'), {...weapon, elementalAilments:2}, 'fire');
  close(base.hitMore, 1.2, 'Elemental Hit flag per-ailment');
  close(base.ailmentMore, 1.2, 'Elemental Hit ailment per-ailment');
  const alt = buildHit(source('ElementalHitAltX'), {...weapon, elementalAilments:2}, 'fire');
  close(alt.hitMore, 1.3, 'Elemental Hit AltX stat per-ailment q20');
  // Molten Strike balls: -50% projectile damage / projectile-hit DoT, and
  // the melee hit itself is not scaled by the projectile factor.
  close(fx('MoltenStrike').projectileDamageMore, .5, 'molten ball -50%');
  close(fx('MoltenStrike').projectileDotDamageMore, .5, 'molten ball dot -50%');
  close(buildHit(source('MoltenStrike'), weapon).hitMore, 1, 'melee part unscaled');
  close(fx('VaalMoltenStrike').hitAilmentDamageWithProjectileMore, 1.1, 'Vaal Molten quality');
  // Cobra Lash remaining-chain bonus: active_skill_projectile_* stat name.
  close(fx('CobraLash').hitMorePerRemainingChain, .05, 'cobra remaining chain');
  close(buildHit(source('CobraLash'), {...weapon, remainingChains:5}).hitMore, 1.25,
    'cobra first hit with 5 remaining chains');
  close(buildHit(source('CobraLash'), weapon).hitMore, 1, 'no remaining-chain context, no scale');
  // Pierce: constant pierce count and pierced-enemy projectile more quality.
  assert.equal(fx('VaalBurningArrow').pierces, 3);
  close(fx('SpectralThrowAltX').piercedEnemyProjectileDamageMore, 1.2, 'pierced more q20');
  close(buildHit(source('SpectralThrowAltX'), {...weapon, pierced:true}).hitMore, 1.2,
    'pierced context applies quality more');
  // Conversions follow the repo 3.19-aligned data, not newer-version values:
  // Glacial Hammer and Burning Arrow both convert 100% in this dataset.
  assert.deepEqual(sourceConversions(source('GlacialHammer'), {}), {cold:1});
  assert.deepEqual(sourceConversions(source('BurningArrow'), {}), {fire:1});
  assert.deepEqual(sourceConversions(source('MoltenStrike'), {}), {fire:.6});
});
