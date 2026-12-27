import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame}
  from '../src/core/engine.mjs';
import {passiveLineEffect} from '../src/game/passive-line-effects.mjs';
import {CLUSTER_KEYSTONES, CLUSTER_NOTABLES} from '../src/data/cluster-jewel-data.mjs';
import {SOCKETS, clusterNodeList} from '../src/game/jewels.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {supportBonuses} from '../src/core/systems.mjs';
import {applyHostileGround, chaosDotResistance, tickHostileGround}
  from '../src/game/ground-buffs.mjs';
import {consumePlayerImpales, inflictPlayerImpale} from '../src/skills/marks.mjs';
import {projectileRules} from '../src/skills/pob-active-segments.mjs';
import {pobSupportActionPlan} from '../src/skills/pob-support-actions.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const EXPECTED_UNSUPPORTED = [
  '+0.2 metres to Melee Strike Range while Holding a Shield',
  'Banner Skills have 10% increased Aura Effect',
  'Banner Skills have 20% increased Area of Effect',
  'Area Skills have 10% chance to Knock Enemies Back on Hit',
  '25% increased Totem Placement range',
  'Arrows gain Critical Strike Chance as they travel farther, up to 100% increased Critical Strike Chance',
  'Arrows gain Damage as they travel farther, dealing up to 50% increased Damage with Hits to targets',
  '8% chance to Knock Enemies Back on Hit with Spell Damage',
  'Ignites you inflict spread to other Enemies within a Radius of 1.5 metres',
  'Freezes you inflict spread to other Enemies within 1.2 metres',
  'Your Critical Strikes Knock Back Shocked Enemies',
  'Minions have 10% chance to Knock Enemies Back on Hit with Attacks',
  'Projectiles deal 20% increased Damage with Hits and Ailments for',
  'each remaining Chain, up to a maximum of 100%',
  'Projectiles deal 35% increased Damage with Hits against nearby Enemies',
  'Brand Recall grants 20% increased Brand Attachment range to recalled Brands',
  'Unattached Brands gain 20% increased Brand Attachment Range per',
  'second, up to a maximum of 100%',
  "5% increased Movement Speed if you've thrown a Trap or Mine Recently",
  '10% chance to throw up to 1 additional Trap or Mine',
  'Gain Arcane Surge when your Mine is Detonated targeting an Enemy',
  'Gain Arcane Surge when your Trap is Triggered by an Enemy',
];

function withNotables(names, keystone = null) {
  const s = createGame('witch', 777);
  s.level = 100;
  equipGemAttributes(s);
  const socket = SOCKETS.find(x => x.region === 'witch' && x.acceptsClusterJewel);
  assert.ok(perform(s, 'allocate-path', {nodeId: socket.nodeId}).ok);
  const jewel = keystone
    ? {id: 'ks', kind: 'cluster', size: 'small', nodes: 3, sockets: 0,
       enchant: 'nothingness', level: 80, rarity: 'rare',
       affixes: [{id: `keystone:${keystone}`, side: 'prefixes', values: []}],
       name: '小型星团珠宝'}
    : {id: 'mega', kind: 'cluster', size: 'medium', nodes: 4, sockets: 0,
       enchant: 'nothingness', level: 80, rarity: 'unique', unique: 'megalomaniac',
       name: 'Megalomaniac',
       affixes: names.map(name => ({id: `notable:${name}`, side: 'prefixes', values: []}))};
  s.jewelBag = [jewel];
  assert.ok(perform(s, 'jewel', {branch: socket.branch, id: jewel.id}).ok);
  const nodes = clusterNodeList(jewel);
  const order = [nodes[0].index];
  for (let i = 0; i < order.length; i++)
    for (const link of nodes.find(n => n.index === order[i]).links)
      if (!order.includes(link)) order.push(link);
  for (const index of order)
    assert.ok(perform(s, 'cluster', {branch: socket.branch, index}).ok, `allocate ${index}`);
  const stats = getStats(s);
  s.running = true;
  s.autoFlask = false;
  s.playerHp = stats.maxHp;
  s.mana = stats.manaCap;
  return s;
}

function equipGem(s, id, index, slot = 'body') {
  if (!s.equipment[slot]) s.equipment[slot] = generateItem(s, 1, 'normal', slot);
  if (!s.equipment[slot].sockets?.colors?.length)
    s.equipment[slot].sockets = createSocketLayout(Array(6).fill('白'), [[0, 1, 2, 3, 4, 5]]);
  const instance = createGemInstance(s, id, {level: 20});
  const result = perform(s, 'gem-socket', {slot, index, id: instance.id});
  assert.ok(result.ok, result.message);
  return instance;
}

test('remaining cluster lines parse magnitudes from text', () => {
  const stats = line => passiveLineEffect(line)?.stats;
  assert.deepEqual(stats('25% chance to gain an Endurance Charge each second while Channelling'),
    {enduranceChargeChancePerSecondWhileChannelling: .25});
  assert.deepEqual(stats("+20% to Critical Strike Multiplier if you've been Channelling for at least 1 second"),
    {critMultiIfChannellingPct: .2, critMultiChannellingSeconds: 1});
  assert.deepEqual(stats('Remove a Curse after Channelling for 2 seconds'),
    {removeCurseAfterChannellingSeconds: 2});
  assert.deepEqual(stats('Gain Arcane Surge after Channelling for 1 second'),
    {arcaneSurgeAfterChannellingSeconds: 1});
  assert.deepEqual(stats("Gain Alchemist's Genius when you use a Flask"),
    {alchemistGeniusOnFlaskUse: 1});
  assert.deepEqual(stats('10% increased Movement Speed while under no Flask Effects'),
    {movementSpeedNoFlaskEffectPct: .1});
  assert.deepEqual(stats('Remove Bleeding when you use a Life Flask'),
    {removeBleedingOnLifeFlask: 1});
  assert.deepEqual(stats('40% reduced Effect of Non-Damaging Ailments on you during Effect of any Life Flask'),
    {reducedNonDamagingAilmentEffectDuringLifeFlaskPct: .4});
  assert.deepEqual(stats('25% chance to gain a Power Charge when you use a Mana Flask'),
    {powerChargeChanceOnManaFlask: .25});
  assert.deepEqual(passiveLineEffect('40% increased Critical Strike Chance against Taunted Enemies').conditions,
    [{combat: 'enemyTaunted', stats: {critChancePct: .4}}]);
  assert.deepEqual(passiveLineEffect('+10% to Critical Strike Multiplier against Taunted Enemies').conditions,
    [{combat: 'enemyTaunted', stats: {critMulti: .1}}]);
  assert.deepEqual(stats('Spells which can gain Intensity have +1 to maximum Intensity'),
    {maxIntensityBonus: 1});
  assert.deepEqual(stats('Skills Supported by Unleash have 30% increased Seal gain frequency'),
    {sealGainFrequencyPct: .3});
  assert.deepEqual(stats('+30% Chaos Resistance against Damage Over Time'),
    {chaosResistanceAgainstDotPct: .3});
  assert.deepEqual(stats('30% chance to Avoid being Impaled'), {impaleAvoidance: .3});
  assert.deepEqual(stats('+12% chance to Suppress Spell Damage while moving'),
    {suppressionWhileMovingPct: .12});
  assert.match(passiveLineEffect('+12% chance to Suppress Spell Damage while moving').text,
    /无移动概念，战斗中生效/);
  assert.deepEqual(stats('Unaffected by Burning Ground'), {unaffectedByBurningGround: 1});
  assert.deepEqual(stats('Unaffected by Chilled Ground'), {unaffectedByChilledGround: 1});
  assert.deepEqual(stats('Unaffected by Shocked Ground'), {unaffectedByShockedGround: 1});
  assert.deepEqual(stats('Projectiles cannot Pierce, Fork or Chain'),
    {projectilesCannotPierceForkChain: 1});
  assert.deepEqual(stats('1% increased Fishing Line Strength'), {fishingLineStrengthPct: .01});
  assert.match(passiveLineEffect('1% increased Fishing Line Strength').text,
    /无钓鱼系统，暂无实际效果/);
});

test('target notables/keystones mapped; exactly the 22 spatial/banner/trap lines remain', () => {
  for (const name of ['Enduring Focus', 'Precise Focus', 'Hex Breaker', 'Arcane Adept',
    'Spiked Concoction', 'Fasting', "Mender's Wellspring", 'Numbing Elixir',
    'Liquid Inspiration', 'Provocateur', 'Intensity', 'Seal Mender',
    'Exposure Therapy', 'Readiness', 'Darting Movements', 'Fire Attunement',
    'Hibernator', 'Capacitor'])
    assert.deepEqual(CLUSTER_NOTABLES[name].unsupported ?? [], [], name);
  assert.deepEqual(CLUSTER_KEYSTONES.Kineticism.unsupported ?? [], []);
  assert.deepEqual(CLUSTER_KEYSTONES.Pitfighter.unsupported ?? [], []);
  const remaining = [...Object.values(CLUSTER_NOTABLES), ...Object.values(CLUSTER_KEYSTONES)]
    .flatMap(entry => entry.unsupported ?? []);
  assert.deepEqual(remaining.sort(), [...EXPECTED_UNSUPPORTED].sort());
});

test('channelling gates: Precise Focus crit multi and Arcane Adept surge after 1s', () => {
  const s = withNotables(['Precise Focus', 'Arcane Adept', 'Enduring Focus']);
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', 'staff');
  equipGem(s, 'cyclone', 0);
  assert.ok(perform(s, 'skill', {skillId: 'cyclone'}).ok);
  const before = getStats(s);
  assert.equal(before.arcaneSurgeActive || 0, 0);
  s.channelSkillId = 'cyclone';
  s.channelSeconds = .5;
  assert.equal(getStats(s).critMulti, before.critMulti);
  s.channelSeconds = 1.5;
  const after = getStats(s);
  assert.ok(Math.abs(after.critMulti - before.critMulti - .2) < 1e-9,
    `${before.critMulti} -> ${after.critMulti}`);
  assert.equal(after.arcaneSurgeActive, 1);
});

test('Enduring Focus rolls endurance charges per channelling second; Hex Breaker removes curse aura', () => {
  const s = withNotables(['Enduring Focus', 'Hex Breaker', 'Precise Focus']);
  s.equipment.weapon = generateItem(s, 1, 'normal', 'weapon', 'staff');
  equipGem(s, 'cyclone', 0);
  assert.ok(perform(s, 'skill', {skillId: 'cyclone'}).ok);
  s.charges.enabled = true;
  advanceGame(s, .25); // spawn enemy
  s.enemy.hp = 1e12; s.enemy.maxHp = 1e12; s.enemy.damage = 0;
  s.enemy.monsterMods = ['hexer'];
  let sawEndurance = false;
  for (let i = 0; i < 80; i++) {
    s.mana = 1e6; s.playerHp = getStats(s).maxHp; advanceGame(s, .25);
    if ((s.charges.stacks.endurance?.length || 0) > 0) sawEndurance = true;
  }
  assert.ok(s.channelSeconds >= 2, `channelSeconds ${s.channelSeconds}`);
  assert.equal(s.curseRemovedEnemyStartedAt, s.enemy.startedAt);
  assert.ok(sawEndurance, 'endurance charge should have been gained while channelling');
});

test('flask hooks: genius buff, bleed removal, fasting and numbing folds', () => {
  const s = withNotables(['Spiked Concoction', "Mender's Wellspring", 'Fasting']);
  const idle = getStats(s);
  assert.equal(idle.anyFlaskEffectActive, 0);
  const baseSpeed = idle.movementSpeed;
  s.playerAilments.bleeds = [{rate: 10, remaining: 5}];
  s.playerHp = idle.maxHp * .5;
  assert.ok(perform(s, 'flask').ok);
  assert.deepEqual(s.playerAilments.bleeds, [], 'life flask removes bleeding');
  const during = getStats(s);
  assert.equal(during.alchemistGeniusActive, 1);
  assert.ok(Math.abs(during.flaskChargeGainPct - idle.flaskChargeGainPct - .2) < 1e-9);
  assert.ok(Math.abs(during.flaskEffectPct - idle.flaskEffectPct - .1) < 1e-9);
  assert.ok(Math.abs(during.movementSpeed - (baseSpeed - .1)) < 1e-9,
    'fasting speed drops while a flask effect is active');
});

test('Numbing Elixir reduces chill/shock effect during life flask', () => {
  const s = withNotables(['Numbing Elixir']);
  const before = getStats(s);
  s.flaskHealing = 3;
  const during = getStats(s);
  assert.ok(Math.abs((during.chillEffectTakenPct || 0) - (before.chillEffectTakenPct || 0) + .4) < 1e-9);
  assert.ok(Math.abs((during.shockEffectTakenPct || 0) - (before.shockEffectTakenPct || 0) + .4) < 1e-9);
});

test('Liquid Inspiration: mana flask use can grant a power charge', () => {
  const s = withNotables(['Liquid Inspiration']);
  s.charges.enabled = true;
  // Force the 25% roll by trying seeds through repeated drinks.
  let gained = false;
  for (let i = 0; i < 60 && !gained; i++) {
    // A hybrid flask counts as a mana flask for the on-use roll.
    s.flasks[0] = {flask: {id: 'hybrid-test', baseId: 'hybrid', kind: 'hybrid',
        name: '混合药剂', level: 1, rarity: 'normal', quality: 0, affixes: []},
      charges: 30, activeUntil: 0, mode: 'full'};
    advanceGame(s, .25);
    gained = (s.charges.stacks.power?.length || 0) > 0;
  }
  assert.ok(gained, 'power charge should eventually be granted on mana flask use');
});

test('Provocateur crit only against taunted enemies', () => {
  const s = withNotables(['Provocateur']);
  advanceGame(s, .25);
  s.enemy.hp = 1e12; s.enemy.maxHp = 1e12; s.enemy.damage = 0;
  const plain = getStats(s);
  s.enemy.tauntUntil = s.elapsed + 5;
  const taunted = getStats(s);
  assert.ok(Math.abs(taunted.critChancePct - plain.critChancePct - .4) < 1e-9,
    `${plain.critChancePct} -> ${taunted.critChancePct}`);
  assert.ok(Math.abs(taunted.critMulti - plain.critMulti - .1) < 1e-9);
});

test('Darting Movements suppression in combat (annotated substitute)', () => {
  const s = withNotables(['Darting Movements']);
  const out = getStats(s);
  advanceGame(s, .25);
  const inCombat = getStats(s);
  assert.ok(Math.abs(inCombat.suppression - out.suppression - .12) < 1e-9,
    `${out.suppression} -> ${inCombat.suppression}`);
});

test('hostile ground ticks and ground immunity zeroes it', () => {
  const plain = withNotables(['Fasting']);
  plain.barrier = 0;
  const hp0 = plain.playerHp;
  applyHostileGround(plain, 'burning', 4, 100);
  tickHostileGround(plain, getStats(plain), 1);
  assert.ok(plain.playerHp < hp0, 'burning ground should damage a non-immune player');
  applyHostileGround(plain, 'chilled', 4);
  tickHostileGround(plain, getStats(plain), .25);
  assert.ok(plain.playerAilments.chill > 0);
  applyHostileGround(plain, 'shocked', 4);
  tickHostileGround(plain, getStats(plain), .25);
  assert.ok(plain.playerAilments.shock > 0);

  const immune = withNotables(['Fire Attunement', 'Hibernator', 'Capacitor']);
  immune.barrier = 0;
  const ihp = immune.playerHp;
  applyHostileGround(immune, 'burning', 4, 100);
  applyHostileGround(immune, 'chilled', 4);
  applyHostileGround(immune, 'shocked', 4);
  tickHostileGround(immune, getStats(immune), 1);
  assert.equal(immune.playerHp, ihp);
  assert.equal(immune.playerAilments.chill, 0);
  assert.equal(immune.playerAilments.shock, 0);
});

test('Exposure Therapy adds chaos resistance against DoT only', () => {
  const s = withNotables(['Exposure Therapy']);
  const stats = getStats(s);
  assert.equal(stats.chaosResistanceAgainstDotPct, .3);
  assert.ok(Math.abs(chaosDotResistance(stats)
    - Math.min(.9, (stats.chaosResistance || 0) + .3)) < 1e-9);
  s.barrier = 0;
  const hp0 = s.playerHp;
  applyHostileGround(s, 'desecrated', 4, 100);
  tickHostileGround(s, stats, 1);
  const taken = hp0 - s.playerHp;
  const expected = 100 * (1 - chaosDotResistance(stats));
  assert.ok(Math.abs(taken - expected) < 1e-6, `${taken} vs ${expected}`);
});

test('Readiness impale avoidance and stored impale consumption', () => {
  const s = withNotables(['Readiness']);
  const stats = getStats(s);
  assert.equal(stats.impaleAvoidance, .3);
  // rng: first roll passes chance, second roll avoids (0.1 < 0.3).
  const rolls = [.5, .1];
  assert.equal(inflictPlayerImpale(s, stats, 1000, 1, () => rolls.shift()), false);
  assert.equal(s.playerImpales?.length || 0, 0);
  const rolls2 = [.5, .9];
  assert.equal(inflictPlayerImpale(s, stats, 1000, 1, () => rolls2.shift()), true);
  assert.equal(consumePlayerImpales(s), 100); // 10% of 1000
  assert.equal(s.playerImpales[0].hits, 4);
});

test('Intensity cap +1 and stacks build on cast', () => {
  const s = withNotables(['Intensity']);
  assert.equal(getStats(s).maxIntensityBonus, 1);
  equipGem(s, 'pob-crackling-lance', 0);
  assert.ok(perform(s, 'skill', {skillId: 'pob-crackling-lance'}).ok);
  advanceGame(s, .25);
  s.enemy.hp = 1e12; s.enemy.maxHp = 1e12; s.enemy.damage = 0;
  for (let i = 0; i < 40 && (s.intensityStacks || 0) < 4; i++) {
    s.mana = 1e6;
    advanceGame(s, .25);
  }
  assert.equal(s.intensityStacks, 4, 'cap is 3 + 1 with the notable');
});

test('Seal Mender shortens Unleash seal interval', () => {
  const plain = withNotables(['Fasting']);
  plain.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  equipGem(plain, 'fireball', 0, 'weapon');
  equipGem(plain, 'pob-support-unleash', 1, 'weapon');
  assert.ok(perform(plain, 'skill', {skillId: 'fireball'}).ok);
  const base = supportBonuses(plain, getStats(plain)).seals;
  assert.ok(base?.intervalMs > 0, 'unleash seals present');

  const s = withNotables(['Seal Mender']);
  s.equipment.weapon.sockets = createSocketLayout(['白', '白'], [[0, 1]]);
  equipGem(s, 'fireball', 0, 'weapon');
  equipGem(s, 'pob-support-unleash', 1, 'weapon');
  assert.ok(perform(s, 'skill', {skillId: 'fireball'}).ok);
  const faster = supportBonuses(s, getStats(s)).seals;
  assert.ok(Math.abs(faster.intervalMs - base.intervalMs / 1.3) < 1e-6,
    `${base.intervalMs} -> ${faster.intervalMs}`);
});

test('Kineticism zeroes pierce/fork/chain in support plan and active topology', () => {
  const plan = pobSupportActionPlan(
    {projectiles: {pierce: 2, fork: 1, additionalForks: 1, chains: 3}},
    {projectiles: 1, chains: 1, pierces: 1, noPierceForkChain: true});
  assert.equal(plan.chains, 0);
  assert.ok(plan.segments.every(segment => !['pierce', 'fork', 'chain'].includes(segment.kind)),
    JSON.stringify(plan.segments));
  const rules = projectileRules(
    {stats: {base_number_of_projectiles: 1, number_of_chains: 2,
      projectile_number_to_split: 2, projectile_base_number_of_targets_to_pierce: 3},
     flags: [], effectId: 'x', skillTypes: ['Projectile']},
    {additionalProjectiles: 0, additionalChains: 2, noPierceForkChain: true});
  assert.equal(rules.chains, 0);
  assert.equal(rules.splits, 0);
  assert.equal(rules.pierces, 0);
  const s = withNotables([], 'Kineticism');
  const stats = getStats(s);
  assert.equal(stats.projectilesCannotPierceForkChain, 1);
  assert.equal(stats.additionalChains || 0, 0);
  const bonus = supportBonuses(s, stats);
  assert.equal(bonus.additionalChains, 0);
  if (bonus.projectiles) {
    assert.equal(bonus.projectiles.pierce || 0, 0);
    assert.equal(bonus.projectiles.chains || 0, 0);
  }
});

test('Pitfighter fishing line recorded with annotation, no engine effect', () => {
  const s = withNotables([], 'Pitfighter');
  assert.equal(getStats(s).fishingLineStrengthPct, .01);
});

test('new state fields survive save/load round-trip', () => {
  const s = withNotables(['Enduring Focus', 'Intensity', 'Seal Mender']);
  s.channelSkillId = 'cyclone';
  s.channelSeconds = 1.5;
  s.intensityStacks = 3;
  s.intensitySkillId = 'pob-crackling-lance';
  s.unleashSeals = 2;
  s.alchemistGeniusUntil = s.elapsed + 3;
  s.playerImpales = [{damage: 50, hits: 4, remaining: 6}];
  const loaded = deserializeGame(serializeGame(s));
  assert.equal(loaded.channelSkillId, 'cyclone');
  assert.equal(loaded.channelSeconds, 1.5);
  assert.equal(loaded.intensityStacks, 3);
  assert.equal(loaded.unleashSeals, 2);
  assert.equal(loaded.playerImpales[0].damage, 50);
});
