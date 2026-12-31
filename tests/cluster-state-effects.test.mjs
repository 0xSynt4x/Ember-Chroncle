import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, perform, getStats, advanceGame, generateItem} from '../src/core/engine.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {CLUSTER_NOTABLES} from '../src/data/cluster-jewel-data.mjs';
import {SOCKETS, clusterNodeList} from '../src/game/jewels.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {applyCurseGems, enemyCursed} from '../src/skills/curse-gems.mjs';
import {outgoing, enemyDefense} from '../src/combat/defense.mjs';
import {allyClock} from '../src/combat/allies.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

test('cluster state lines parse magnitudes from text', () => {
  const stats = line => passiveLineEffect(line)?.stats;
  // Heralds
  assert.deepEqual(stats('Nearby Enemies have Fire Exposure while you are affected by Herald of Ash'),
    {heraldExposureFire: 1});
  assert.deepEqual(stats('20% increased Damage while affected by a Herald'),
    {damageWhileHeraldPct: .2});
  assert.deepEqual(stats('Minions deal 35% increased Damage while you are affected by a Herald'),
    {minionDamageWhileHeraldPct: .35});
  assert.deepEqual(stats('Herald Skills deal 40% increased Damage'), {heraldSkillDamagePct: .4});
  assert.deepEqual(stats('Minions have 10% increased Movement Speed for each Herald affecting you'),
    {minionMovementSpeedPerHeraldPct: .1});
  // Curses
  assert.deepEqual(stats('Enemies you Curse take 6% increased Damage'),
    {cursedEnemyDamageTakenPct: .06});
  assert.deepEqual(stats('Enfeeble can affect Hexproof Enemies'),
    {'hexproofPierce:pob-enfeeble': 1});
  assert.deepEqual(stats('Temporal Chains can affect Hexproof Enemies'),
    {'hexproofPierce:mechanic-curse-chains': 1});
  assert.deepEqual(stats('Enemies Cursed by you have Malediction if 33% of Curse Duration expired'),
    {maledictionCurseExpiredFraction: .33});
  assert.deepEqual(passiveLineEffect(
    '30% increased Damage with Ignites inflicted on Cursed Enemies').conditions,
    [{combat: 'enemyCursed', stats: {ignitePct: .3}}]);
  // Minions
  assert.deepEqual(stats('Minions have a 12% chance to Impale on Hit with Attacks'),
    {minionImpaleChance: .12});
  assert.deepEqual(stats('Summoned Skeletons have 10% chance to Wither Enemies for 2 seconds on Hit'),
    {skeletonWitherChance: .1, skeletonWitherDuration: 2});
  assert.deepEqual(stats('+5 to Maximum Virulence'), {maxVirulenceBonus: 5});
  assert.deepEqual(stats('Minions Leech 0.4% of Damage as Life'), {minionLeechPct: .004});
  // Totems / brands
  assert.deepEqual(stats("Totems gain +25% to Chaos Resistance"), {totemChaosResistance: .25});
  assert.deepEqual(stats('30% increased Totem Damage if you haven\'t Summoned a Totem in the past 2 seconds'),
    {totemDamageIfNotSummonedPct: .3, totemDamageIfNotSummonedSeconds: 2});
  assert.deepEqual(stats('Brand Recall has 4% increased Cooldown Recovery Rate per Brand, up to a maximum of 40%'),
    {brandRecallCooldownRecoveryPerBrandPct: .04, brandRecallCooldownRecoveryCapPct: .4});
  assert.deepEqual(stats('Skills which create Brands have 35% chance to create an additional Brand'),
    {additionalBrandChance: .35});
});

test('herald/curse/minion/totem/brand notables have no unsupported lines left', () => {
  const done = ['Purposeful Harbinger', 'Heraldry', 'Endbringer', 'Cult-Leader',
    'Empowered Envoy', 'Dark Messenger', 'Agent of Destruction', 'Lasting Impression',
    'Self-Fulfilling Prophecy', 'Invigorating Portents', 'Pure Agony', 'Disciples',
    'Sap Psyche', 'Evil Eye', 'Forbidden Words', "Doedre's Spite",
    'Victim Maker', 'Master of Fear', 'Wish for Death', 'Lord of Drought',
    'Blizzard Caller', 'Tempt the Storm', 'Misery Everlasting', 'Exploit Weakness',
    "Doedre's Gluttony", "Doedre's Apathy", 'Master of the Maelstrom',
    'Renewal', 'Raze and Pillage', 'Rotten Claws', 'Call to the Slaughter',
    'Skeletal Atrophy', 'Hulking Corpses', 'Primordial Bond', 'Blessed Rebirth',
    'Life from Death', 'Feasting Fiends',
    'Ancestral Echo', 'Ancestral Might', 'Ancestral Preservation', 'Snaring Spirits',
    'Sleepless Sentries', 'Ancestral Guidance', 'Ancestral Inspiration',
    'Remarkable', 'Holy Conquest'];
  for (const name of done)
    assert.equal(CLUSTER_NOTABLES[name].unsupported, undefined,
      `${name}: ${CLUSTER_NOTABLES[name].unsupported}`);
  // Spatial lines land in named stats annotated 暂无实际效果
  // (single-target model), never in a generic damage bonus.
  assert.equal(CLUSTER_NOTABLES['Ancestral Reach'].stats.totemPlacementRangePct, .25);
  assert.equal(CLUSTER_NOTABLES['Chip Away'].stats.brandRecallAttachmentRangePct, .2);
});

// Socket a Megalomaniac carrying the given notables and allocate it fully.
function withNotables(names) {
  const s = createGame('witch', 21);
  s.level = 100;
  equipGemAttributes(s);
  const socket = SOCKETS.find(x => x.region === 'witch' && x.acceptsClusterJewel);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  const jewel = {id: 'mega', kind: 'cluster', size: 'medium', nodes: 4, sockets: 0,
    enchant: 'nothingness', level: 80, rarity: 'unique', unique: 'megalomaniac',
    name: 'Megalomaniac',
    affixes: names.map(name => ({id: `notable:${name}`, side: 'prefixes', values: []}))};
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: socket.branch, id: 'mega'}).ok);
  const nodes = clusterNodeList(jewel);
  const order = [nodes[0].index];
  for (let i = 0; i < order.length; i++)
    for (const link of nodes.find(n => n.index === order[i]).links)
      if (!order.includes(link)) order.push(link);
  for (const index of order)
    assert.ok(perform(s, 'cluster', {branch: socket.branch, index}).ok, `allocate ${index}`);
  return s;
}

function equipGem(s, id, index = 1) {
  if (!s.equipment.body) s.equipment.body = generateItem(s, 1, 'normal', 'body');
  // A generated body armour already carries 2 sockets, so only checking
  // for an empty layout leaves index 2 invalid ('插槽位置无效').
  // Expand to the requested index, preserving already-socketed gems.
  const colors = s.equipment.body.sockets?.colors || [];
  if (colors.length <= index) {
    const gemIds = s.equipment.body.sockets?.gemIds || [];
    const layout = createSocketLayout(
      [...colors, ...Array(index + 1 - colors.length).fill('白')],
      [Array.from({length: index + 1}, (_, i) => i)]);
    layout.gemIds = layout.gemIds.map((_, i) => gemIds[i] ?? null);
    s.equipment.body.sockets = layout;
  }
  const instance = createGemInstance(s, id, {level: 20});
  const result = perform(s, 'gem-socket', {slot: 'body', index, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

test('herald state gates fold into damage/minion/ailment channels', () => {
  const s = withNotables(['Endbringer', 'Cult-Leader', 'Agent of Destruction']);
  const before = getStats(s);
  assert.equal(before.damageWhileHeraldPct, .2);
  assert.equal(before.heraldCount || 0, 0);
  equipGem(s, 'pob-herald-of-ash');
  const after = getStats(s);
  assert.equal(after.heraldCount, 1);
  // .2 while-herald + .05 per-herald (Endbringer) + .25 elemental
  // (Agent of Destruction, folded into damagePct for elemental skills).
  assert.ok(Math.abs(after.damagePct - before.damagePct - .5) < 1e-9,
    `damagePct ${before.damagePct} -> ${after.damagePct}`);
  assert.ok(Math.abs(after.minionPct - before.minionPct - .35) < 1e-9);
  assert.ok(Math.abs(after.igniteChance - before.igniteChance - .1) < 1e-9);
  assert.ok(Math.abs(after.elementalDamagePct - before.elementalDamagePct - .25) < 1e-9);
});

test('heraldry exposure lowers enemy resistance only with that herald', () => {
  const s = withNotables(['Heraldry', 'Endbringer', 'Cult-Leader']);
  s.running = true;
  advanceGame(s, .25);
  const plain = enemyDefense(s, s.enemy, getStats(s)).resistance.fire;
  equipGem(s, 'pob-herald-of-ash');
  const exposed = enemyDefense(s, s.enemy, getStats(s)).resistance.fire;
  assert.ok(Math.abs(plain - exposed - .1) < 1e-9, `${plain} -> ${exposed}`);
});

test('hexproof blocks hexes, pierce passive and marks still apply', () => {
  const s = withNotables(["Doedre's Spite", 'Evil Eye', 'Victim Maker']);
  // 3.19 cluster notables carry no per-curse hexproof pierce (that was
  // the post-3.19 curse rework); the 3.19 pierce source is Occultist
  // Profane Bloom: "Your Hexes can affect Hexproof Enemies".
  assert.ok(perform(s, 'ascend', {id: 'occultist'}).ok);
  assert.ok(perform(s, 'asc-allocate', {id: 31984}).ok); // ES, Curse Effect
  assert.ok(perform(s, 'asc-allocate', {id: 37127}).ok); // Profane Bloom
  equipGem(s, 'pob-enfeeble', 1);
  equipGem(s, 'pob-assassins-mark', 2);
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp: 1e7, maxHp: 1e7, interval: 10, monsterMods: ['hexproof']});
  delete s.enemy.curseGems;
  s.mana = getStats(s).manaCap;
  const noPierce = {...getStats(s), hexproofPierce: 0,
    'hexproofPierce:pob-enfeeble': 0};
  const applied = applyCurseGems(s, noPierce, 'tick');
  assert.ok(!applied.includes('pob-enfeeble'), 'hex blocked by hexproof');
  assert.ok(applied.includes('pob-assassins-mark'), 'mark unaffected');
  // Profane Bloom folds into the generic pierce stat.
  assert.equal(getStats(s).hexproofPierce, 1);
  delete s.enemy.curseGems;
  const pierced = applyCurseGems(s, getStats(s), 'tick');
  assert.ok(pierced.includes('pob-enfeeble'), 'pierce passive lets the hex apply');
  assert.ok(enemyCursed(s, s.enemy));
  assert.ok(s.recent.curseEnemy !== undefined);
});

test('cursed-enemy taken, malediction and unnerve scale outgoing damage', () => {
  const s = withNotables(['Evil Eye', 'Victim Maker', 'Master of Fear']);
  s.running = true;
  advanceGame(s, .25);
  const e = s.enemy;
  Object.assign(e, {hp: 1e7, maxHp: 1e7, interval: 10});
  const stats = {...getStats(s), skillTags: ['法术']};
  const plain = outgoing(s, e, 100, {fire: 100}, undefined, stats);
  e.curseGems = {'pob-enfeeble': {until: s.elapsed + 5, appliedAt: s.elapsed,
    duration: 10, level: 20, quality: 0, scale: 1}};
  const cursed = outgoing(s, e, 100, {fire: 100}, undefined, stats);
  // Evil Eye 6% + Unnerve 10% (spell) as increased damage taken.
  assert.ok(Math.abs(cursed / plain - 1.16) < 1e-9, `${plain} -> ${cursed}`);
  e.curseGems['pob-enfeeble'].appliedAt = s.elapsed - 5; // 50% expired >= 33%
  const maledicted = outgoing(s, e, 100, {fire: 100}, undefined, stats);
  assert.ok(Math.abs(maledicted / plain - 1.26) < 1e-9, `${plain} -> ${maledicted}`);
});

test('totem recent gates: speed/onslaught while fresh, damage while stale', () => {
  const s = withNotables(['Ancestral Echo', 'Sleepless Sentries', 'Ancestral Might']);
  const stale = getStats(s);
  assert.ok(Math.abs((stale.totemPct || 0) - .3) < 1e-9, `totemPct ${stale.totemPct}`);
  assert.ok(!stale.onslaughtActive);
  s.recent.totemSummon = s.elapsed;
  const fresh = getStats(s);
  assert.ok(fresh.onslaughtActive);
  assert.ok(fresh.attackSpeed > stale.attackSpeed);
  assert.ok(Math.abs((fresh.totemPct || 0)) < 1e-9, 'no stale bonus right after summoning');
});

test('brand area after half duration folds into area of effect', () => {
  const s = withNotables(['Holy Conquest', 'Remarkable', 'Chip Away']);
  const before = getStats(s).areaOfEffectPct;
  s.deployments.instances.push({id: 999, kind: 'brand', sourceId: 'x',
    definitionId: 'pob-storm-brand', level: 20, count: 1,
    duration: 10, interval: 1, cooldown: 0, detonation: 'none',
    targetAt: s.deployments.targetAt, startedAt: s.elapsed - 6,
    expiresAt: s.elapsed + 4, status: 'active', detonatedAt: null,
    cooldownUntil: null, hp: null, maxHp: null, attached: true,
    attachedDuration: 10, detachedDuration: 6, attachedRemaining: 4,
    detachedRemaining: 6, detachedElapsed: 0, pulseElapsed: 0,
    castCost: 0, ownerAreaPct: 0});
  const after = getStats(s).areaOfEffectPct;
  // .25 brand area after half duration + .2 Chip Away recall attachment
  // range (scoped-range fold, 2026-12-28) once a brand is deployed.
  assert.ok(Math.abs(after - before - .45) < 1e-9, `${before} -> ${after}`);
});

test('recently created minions gain attack/cast and movement speed', () => {
  const unit = {id: 1, hp: 100, maxHp: 100, travel: .5, onslaughtUntil: 0,
    spawnedAt: 10};
  const s = {elapsed: 12, allies: {mode: 'pack', units: [unit, {...unit, id: 2}]},
    skillId: 'summon'};
  const r = {minionRecentAttackCastSpeedPct: .1, minionRecentMovementSpeedPct: .3};
  const clock = allyClock(s, r, s.allies.units[0]);
  assert.ok(Math.abs(clock.speed - 1.1) < 1e-9);
  assert.ok(Math.abs(clock.movementSpeed - 1.3) < 1e-9);
  s.elapsed = 20; // no longer recent
  const later = allyClock(s, r, s.allies.units[0]);
  assert.ok(Math.abs(later.speed - 1) < 1e-9);
  assert.ok(Math.abs(later.movementSpeed - 1) < 1e-9);
});
