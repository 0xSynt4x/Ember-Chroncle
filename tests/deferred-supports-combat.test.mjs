import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, generateItem, getStats, perform} from '../src/core/engine.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {curseEnemyDamageLess, curseActionSpeedLess} from '../src/skills/curse-gems.mjs';

// Combat wiring for the eight supports that were socketable but marked
// deferred (trigger/deployment/reservation archetypes): Cast when Damage
// Taken, Cast when Stunned, Manaforged Arrows, Focused Ballista,
// Arrogance, Generosity, Guardian's Blessing, Eldritch Blasphemy.
// Values come from GEM_LEVEL_DATA level rows / PoB secondary rows.
function setup(groups, {cls = 'witch', seed = 99, enemyDamage = 0, enemyInterval = 10} = {}) {
  const s = createGame(cls, seed);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  const gems = {};
  for (const [slot, ids] of Object.entries(groups)) {
    if (!s.equipment[slot]) s.equipment[slot] = generateItem(s, 1, 'normal', slot);
    s.equipment[slot].sockets = createSocketLayout(
      Array(Math.max(1, ids.length)).fill('白'),
      [ids.map((_, index) => index)],
    );
    ids.forEach((entry, index) => {
      const [id, level] = Array.isArray(entry) ? entry : [entry, 20];
      const gem = createGemInstance(s, id, {level});
      const result = perform(s, 'gem-socket', {slot, index, id: gem.id});
      assert.ok(result.ok, result.message);
      gems[id] = gem;
    });
  }
  s.socketSlot = 'body';
  s.running = true;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: enemyDamage,
    interval: enemyInterval,accuracy:1e9,monsterMods:[]});
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  return {s, gems};
}

// Advance in 1s chunks, topping the player up so a hard-hitting enemy
// cannot end the encounter before the trigger counter fills.
function advanceToppedUp(s, seconds) {
  for (let i = 0; i < seconds; i++) {
    s.playerHp = getStats(s).maxHp;
    s.mana = getStats(s).manaCap;
    advanceGame(s, 1);
    if (s.enemy) Object.assign(s.enemy, {hp: Math.min(s.enemy.hp, 1e12), maxHp: 1e12});
  }
}

test('Cast when Damage Taken triggers the linked spell after the threshold', () => {
  const harmless = setup({weapon: ['fireball', 'pob-support-cast-when-damage-taken']});
  const harmlessBefore = harmless.s.enemy.hp;
  advanceGame(harmless.s, 10);
  assert.equal(harmless.s.enemy.hp, harmlessBefore,
    'supported spell is uncastable by hand and never triggers without damage taken');
  assert.deepEqual(harmless.s.triggerReadyAt ?? {}, {});

  const {s, gems} = setup({weapon: ['fireball', 'pob-support-cast-when-damage-taken']},
    {enemyDamage: 2000, enemyInterval: 1});
  const before = s.enemy.hp;
  advanceToppedUp(s, 30);
  assert.ok(s.triggerReadyAt?.[gems.fireball.id] > 0, 'CWDT should have triggered');
  assert.ok(s.enemy.hp < before, 'triggered spell deals damage');
});

test('Cast when Damage Taken respects the supported spell level requirement cap', () => {
  // CWDT lv1 supports spells with level requirement <= 38; fireball lv20
  // requires 70, so it never triggers even under heavy damage.
  const {s} = setup({weapon: ['fireball', ['pob-support-cast-when-damage-taken', 1]]},
    {enemyDamage: 2000, enemyInterval: 1});
  const before = s.enemy.hp;
  advanceToppedUp(s, 15);
  assert.equal(s.enemy.hp, before);
  assert.deepEqual(s.triggerReadyAt ?? {}, {});
});

test('Cast when Stunned triggers the linked spell when the player is stunned', () => {
  const harmless = setup({weapon: ['fireball', 'pob-support-cast-when-stunned']});
  const harmlessBefore = harmless.s.enemy.hp;
  advanceGame(harmless.s, 10);
  assert.equal(harmless.s.enemy.hp, harmlessBefore,
    'supported spell is uncastable by hand and never triggers without stuns');

  const {s, gems} = setup({weapon: ['fireball', 'pob-support-cast-when-stunned']},
    {enemyDamage: 2000, enemyInterval: 1});
  const before = s.enemy.hp;
  advanceToppedUp(s, 30);
  assert.ok(s.triggerReadyAt?.[gems.fireball.id] > 0, 'CWS should have triggered');
  assert.ok(s.enemy.hp < before, 'triggered spell deals damage');
});

test('Manaforged Arrows triggers the supported bow skill from other bow mana spent', () => {
  const alone = setup({weapon: ['split']}, {cls: 'ranger'});
  const aloneBefore = alone.s.enemy.hp;
  advanceGame(alone.s, 20);
  const aloneLoss = aloneBefore - alone.s.enemy.hp;

  const {s, gems} = setup(
    {weapon: ['split'], body: ['pob-rain-of-arrows', 'pob-support-manaforged-arrows']},
    {cls: 'ranger'});
  const before = s.enemy.hp;
  advanceGame(s, 20);
  assert.ok(s.triggerReadyAt?.[gems['pob-rain-of-arrows'].id] > 0,
    'Manaforged Arrows should have triggered Rain of Arrows');
  assert.ok(before - s.enemy.hp > aloneLoss,
    'triggered bow skill adds damage over the spender alone');

  // Without a spender bow skill the supported skill never fires
  // (witch starter weapon is a spell, so nothing spends bow mana).
  const idle = setup({body: ['pob-rain-of-arrows', 'pob-support-manaforged-arrows']});
  advanceGame(idle.s, 10);
  assert.equal(idle.s.triggerReadyAt?.[idle.gems['pob-rain-of-arrows'].id] ?? 0, 0);
});

test('Focused Ballista speeds up and empowers ballista totems', () => {
  for (const ids of [
    ['split', 'pob-support-ballista-totem'],
    ['pob-siege-ballista'],
  ]) {
    const base = setup({weapon: ids}, {cls: 'ranger'});
    const baseBefore = base.s.enemy.hp;
    advanceGame(base.s, 15);
    const baseTotem = base.s.deployments.instances.find(d => d.kind === 'totem');
    assert.ok(baseTotem);

    const focused = setup({weapon: [...ids, 'pob-support-focused-ballista']}, {cls: 'ranger'});
    const focusedBefore = focused.s.enemy.hp;
    advanceGame(focused.s, 15);
    const focusedTotem = focused.s.deployments.instances.find(d => d.kind === 'totem');
    assert.ok(focusedTotem);
    // Level 20 row: 35% more totem attack speed.
    assert.ok(Math.abs(focusedTotem.interval - baseTotem.interval / 1.35) < 1e-9,
      `interval ${focusedTotem.interval} vs ${baseTotem.interval / 1.35}`);
    assert.ok(focusedBefore - focused.s.enemy.hp > baseBefore - base.s.enemy.hp,
      'focused ballistae deal more damage');
  }
});

test('Arrogance reserves life instead of mana and boosts aura effect', () => {
  // 35% reservation aura: Arrogance 201% multiplier fits the life pool
  // (a 50% aura would reserve over 100% life without efficiency).
  const {s} = setup({body: ['pob-purity-of-fire', 'pob-support-arrogance']});
  const stats = getStats(s);
  const status = Object.values(stats.persistentSkillStatus).find(x => x.id === 'pob-purity-of-fire');
  assert.equal(status.active, true);
  assert.equal(status.pool, 'life');
  assert.equal(stats.manaCap, stats.maxMana, 'no mana reserved');
  assert.ok(stats.lifeReservedPct > 0, 'life reserved instead');
  // Purity of Fire lv20 fire resistance 41%, Arrogance lv20 +19% effect.
  const aloneStats = getStats(setup({body: ['pob-purity-of-fire']}).s);
  assert.ok(Math.abs((stats.fireResistance - aloneStats.fireResistance) - 0.07) < 1e-9,
    `fireResistance ${aloneStats.fireResistance} -> ${stats.fireResistance}`);
});

test('Generosity removes the aura from the player and boosts allies', () => {
  const alone = setup({body: ['pob-determination']});
  const aloneStats = getStats(alone.s);
  const {s} = setup({body: ['pob-determination', 'pob-support-generosity']});
  const stats = getStats(s);
  const status = Object.values(stats.persistentSkillStatus)
    .find(x => x.id === 'pob-determination');
  assert.equal(status.active, true);
  assert.equal(stats.manaCap, aloneStats.manaCap, 'reservation unchanged (100% multiplier)');
  // Determination lv20 armorMorePct 0.49 leaves the player entirely...
  assert.ok(Math.abs((aloneStats.armorMorePct - stats.armorMorePct) - 0.49) < 1e-9,
    `armorMorePct ${aloneStats.armorMorePct} -> ${stats.armorMorePct}`);
  // ...and allies get it with Generosity lv20 +39% effect at 50% coverage.
  assert.ok(Math.abs(stats.allyAura.armorMorePct - 0.49 * 1.39 * 0.5) < 1e-9,
    `allyAura.armorMorePct ${stats.allyAura.armorMorePct}`);
  assert.ok(Math.abs(aloneStats.allyAura.armorMorePct - 0.49 * 0.5) < 1e-9);
  assert.ok(Math.abs(stats.allyAura.armor - 2051 * 1.39 * 0.5) < 1e-9);
});

test("Guardian's Blessing needs a guardian, frees the reservation and drains it", () => {
  const noGuardian = setup({body: ['pob-hatred', 'pob-support-guardians-blessing']});
  let stats = getStats(noGuardian.s);
  let status = Object.values(stats.persistentSkillStatus).find(x => x.id === 'pob-hatred');
  assert.equal(status.active, false, 'no guardian minion linked: aura stays off');
  assert.equal(stats.manaCap, stats.maxMana, 'no reservation either way');

  const {s} = setup({body: ['pob-hatred', 'pob-support-guardians-blessing', 'summon-zombie'],
    helmet:[['pob-desecrate',1]]});
  let sawActive = false;
  let sawDrained = false;
  for (let i = 0; i < 40 && !(sawActive && sawDrained); i++) {
    advanceGame(s, .5);
    stats = getStats(s);
    status = Object.values(stats.persistentSkillStatus).find(x => x.id === 'pob-hatred');
    if (status.active) {
      sawActive = true;
      // Sealed post-3.19 support remains testable for owned copies.
      // Integer aura stats truncate 25 * 1.27 to 31 before conversion.
      assert.ok(Math.abs(stats.extraPhysCold - 0.31) < 1e-9,
        `extraPhysCold ${stats.extraPhysCold}`);
      assert.equal(stats.manaCap, stats.maxMana);
    }
    if (s.allies.units.some(u => u.family === 'raise-zombie' && u.hp < u.maxHp * .8)) {
      sawDrained = true;
    }
  }
  assert.ok(sawActive, 'aura activates once the guardian zombie is summoned');
  assert.ok(sawDrained, 'guardian takes the per-minute physical drain');
});

test('Eldritch Blasphemy reserves, weakens the curse and inflicts Malignant Madness', () => {
  const {s} = setup({body: ['pob-enfeeble', ['pob-support-eldritch-blasphemy', 1]]});
  const stats = getStats(s);
  // Level 1 row: 35% mana reservation.
  assert.equal(stats.manaCap, stats.maxMana - Math.ceil(stats.maxMana * .35 - 1e-9));
  advanceGame(s, 2);
  assert.equal(s.enemy.curseGems['pob-enfeeble']?.scale, 0.75,
    'Eldritch Blasphemy keeps its own 25% less curse effect (3.19)');
  assert.equal(s.enemy.malignantMadness, false, 'madness needs 5s in the aura');
  const lessBefore = curseEnemyDamageLess(s, s.enemy);
  advanceGame(s, 5);
  assert.equal(s.enemy.malignantMadness, true, 'madness after 5s in the aura');
  // 10% less damage dealt and 10% reduced action speed, multiplicative.
  assert.ok(Math.abs(curseEnemyDamageLess(s, s.enemy)
    - (1 - (1 - lessBefore) * 0.9)) < 1e-9);
  assert.ok(Math.abs(curseActionSpeedLess(s, s.enemy) - 0.1) < 1e-9);

  const plain = setup({body: ['pob-enfeeble', 'pob-support-blasphemy']});
  advanceGame(plain.s, 8);
  assert.equal(plain.s.enemy.malignantMadness, false,
    'plain Blasphemy never inflicts madness');
});
