// 3.19 old-form affixes settle for real (user decision 2026-12-31):
// curse-on-hit with increased effect, additional curse, projectile
// attack block. Previously registered as unmapped/unsettled.
import assert from 'node:assert/strict';
import test from 'node:test';
import {pobMod, pobModLines, pobModStats} from '../src/items/pob-mods.mjs';
import {uniqueSystemsOnHit, uniqueSystemsFinalStats}
  from '../src/combat/unique-systems.mjs';
import {incomingParts, expectedIncoming} from '../src/combat/defense.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';

test('curse-on-hit influence mods map to source effect stats', () => {
  const id = 'CurseOnHitConductivityInfluence2___';
  assert.equal(pobMod(id).mapped, true);
  assert.deepEqual(pobModLines({id, values:[32]}),
    ['击中时以导电诅咒敌人，效果提高 32%']);
  assert.deepEqual(pobModStats({id, values:[32]}).global,
    {'curseOnHitEffect:Conductivity': .32});
  const breach = 'BreachBodyVulnerabilityOnHit1';
  assert.equal(pobMod(breach).mapped, true);
  assert.deepEqual(pobModStats({id:breach, values:[25, 40]}).global,
    {'curseOnHitChance:Vulnerability': .25,
     'curseOnHitChanceEffect:Vulnerability': .4});
});

test('hit applies level 1 item curse with source effect added to pool', () => {
  const s = {elapsed:0, equipment:{},
    enemy:{hp:100, name:'猎手', curseGems:{}}};
  uniqueSystemsOnHit(s,
    {'curseOnHitEffect:Conductivity':.32, curseEffectPct:.1},
    {}, {rng:() => 0});
  const entry = s.enemy.curseGems['pob-conductivity'];
  assert.ok(entry);
  assert.equal(entry.level, 1);
  assert.ok(Math.abs(entry.scale - 1.42) < 1e-9);
});

test('chance curse-on-hit rolls per hit', () => {
  const mk = () => ({elapsed:0, equipment:{},
    enemy:{hp:100, name:'猎手', curseGems:{}}});
  const stats = {'curseOnHitChance:Vulnerability':.25,
    'curseOnHitChanceEffect:Vulnerability':.4};
  const miss = mk();
  uniqueSystemsOnHit(miss, stats, {}, {rng:() => .5});
  assert.equal(Object.keys(miss.enemy.curseGems).length, 0);
  const hit = mk();
  uniqueSystemsOnHit(hit, stats, {}, {rng:() => .1});
  assert.ok(hit.enemy.curseGems['pob-vulnerability']);
  assert.ok(Math.abs(hit.enemy.curseGems['pob-vulnerability'].scale - 1.4) < 1e-9);
});

test('additional curse and curse aura efficiency map', () => {
  assert.deepEqual(
    pobModStats({id:'AdditionalCurseOnEnemiesInfluence1', values:[]}).global,
    {additionalCurse:1});
  assert.deepEqual(
    pobModStats({id:'veiled:JunMasterVeiledMaximumCurse', values:[]}).global,
    {additionalCurse:1});
  assert.deepEqual(
    pobModStats({id:'AdditionalCurseOnEnemiesInfluenceMaven_', values:[20]}).global,
    {additionalCurse:1, curseAuraReservationEfficiency:.2});
});

test('projectile block maps, caps, and only covers projectile share', () => {
  const id = 'ChanceToBlockProjectileAttacks6';
  assert.equal(pobMod(id).mapped, true);
  assert.deepEqual(pobModStats({id, values:[12]}).global,
    {projectileBlock:.12});
  const r = {block:.7, projectileBlock:.12, maxBlock:0};
  uniqueSystemsFinalStats({}, {}, r);
  assert.equal(r.projectileBlockChance, .75);
  const cannot = {block:.5, projectileBlock:.12, cannotBlock:1};
  uniqueSystemsFinalStats({}, {}, cannot);
  assert.equal(cannot.projectileBlockChance, 0);
  // Humanoid enemy: half the attack portion is projectile.
  const s = {elapsed:0, enemy:{hp:100, name:'强盗'}};
  const stats = {armor:0, block:.5, projectileBlockChance:.62};
  const parts = incomingParts(s, stats, 100, false, false, false, true);
  assert.ok(Math.abs(parts.attack - 50) < 1e-9, parts.attack);
  const expected = expectedIncoming(s, stats, 100);
  assert.ok(Math.abs(expected - 44) < 1e-9, expected);
});

test('same-curse sources take the strongest, never stack', () => {
  const item = {prefixes:[], base:{}, implicits:[], suffixes:[
    {id:'CurseOnHitVulnerabilityInfluence1', values:[20]},
    {id:'CurseOnHitVulnerabilityInfluence2', values:[32]},
  ]};
  assert.equal(gearStats(item).global['curseOnHitEffect:Vulnerability'], .32);
});

test('chance source coexists with a deterministic source', () => {
  const mk = () => ({elapsed:0, equipment:{},
    enemy:{hp:100, name:'猎手', curseGems:{}}});
  const stats = {'curseOnHitEffect:Vulnerability':.32,
    'curseOnHitChance:Vulnerability':.25,
    'curseOnHitChanceEffect:Vulnerability':.4};
  // Chance roll fails: the deterministic source still applies at 32%.
  const miss = mk();
  uniqueSystemsOnHit(miss, stats, {}, {rng:() => .5});
  assert.ok(Math.abs(miss.enemy.curseGems['pob-vulnerability'].scale - 1.32) < 1e-9);
  // Chance roll succeeds: the stronger 40% effect wins.
  const hit = mk();
  uniqueSystemsOnHit(hit, stats, {}, {rng:() => .1});
  assert.ok(Math.abs(hit.enemy.curseGems['pob-vulnerability'].scale - 1.4) < 1e-9);
});

test('projectile block cap follows Versatile Combatant', () => {
  const r = {block:.5, projectileBlock:.12, maxBlock:0, versatileCombatant:1};
  uniqueSystemsFinalStats({}, {}, r);
  assert.equal(r.projectileBlockChance, .5);
});
