import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ELDRITCH_BOSSES, ELDRITCH_INVITATIONS, ELDRITCH_THRESHOLDS,
  altarEffects, canEnterBoss, chooseAltar, consumeInvitation,
  createAltarRun, createEldritchAtlas, influenceProgress,
  normalizeEldritchAtlas, recordBossKill, recordMapBossKill,
  resolveInfluence, rollAltar, rollBossRewards, setInfluence,
  toggleInfluence,
} from '../src/game/eldritch-atlas.mjs';

const killMaps = (state, maps, tier = 16) => {
  let current = state, drops = [];
  for (let i = 0; i < maps; i++) {
    const result = recordMapBossKill(current, {tier});
    assert.equal(result.counted, true);
    current = result.state;
    if (result.invitation) drops.push(result.invitation.id);
  }
  return {state: current, drops};
};

test('red/blue toggle: select, switch, toggle off, aliases, purity', () => {
  const start = createEldritchAtlas();
  assert.equal(start.influence, null);
  const red = toggleInfluence(start, 'red');
  assert.equal(red.influence, 'exarch');
  assert.equal(start.influence, null, 'input state is not mutated');
  const blue = toggleInfluence(red, 'blue');
  assert.equal(blue.influence, 'eater', 'selecting the other side switches');
  assert.equal(toggleInfluence(blue, 'eater').influence, null, 'reselecting turns off');
  assert.equal(toggleInfluence(blue, 'off').influence, null);
  assert.equal(setInfluence(blue, 'ember').influence, 'exarch');
  assert.equal(setInfluence(blue, 'ichor').influence, 'eater');
  assert.equal(setInfluence(blue, null).influence, null);
  assert.equal(resolveInfluence('searing-exarch'), 'exarch');
  assert.throws(() => toggleInfluence(start, 'green'), TypeError);
});

test('progress counts only T14+ boss kills under an influence', () => {
  let state = createEldritchAtlas();
  let result = recordMapBossKill(state, {tier: 16});
  assert.deepEqual([result.counted, result.reason], [false, 'no-influence']);
  state = setInfluence(state, 'exarch');
  for (const tier of [1, 13, 13.5, undefined]) {
    result = recordMapBossKill(state, {tier});
    assert.deepEqual([result.counted, result.reason], [false, 'tier-too-low'], `tier ${tier}`);
    assert.equal(result.state.progress.exarch, 0);
  }
  result = recordMapBossKill(state, {tier: 14});
  assert.equal(result.counted, true);
  assert.equal(result.invitation, null);
  assert.deepEqual(
    [result.progress.current, result.progress.nextAt, result.progress.remaining,
     result.progress.nextInvitationId],
    [1, 14, 13, 'polaric']);
  assert.equal(state.progress.exarch, 0, 'input state is not mutated');
});

test('14th map drops sub-boss invitation, 28th pinnacle, then cycle resets', () => {
  const {state, drops} = killMaps(setInfluence(createEldritchAtlas(), 'exarch'), 28);
  assert.deepEqual(drops, ['polaric', 'incandescent']);
  assert.equal(state.invitations.polaric, 1);
  assert.equal(state.invitations.incandescent, 1);
  assert.equal(state.progress.exarch, 0, 'counter resets after the pinnacle invitation');
  assert.equal(state.totalMaps.exarch, 28);
  const again = killMaps(state, 28);
  assert.deepEqual(again.drops, ['polaric', 'incandescent'], 'cycle repeats');
  assert.equal(again.state.invitations.incandescent, 2);
  assert.equal(again.state.totalMaps.exarch, 56);
});

test('blue side drops writhing then screaming; counters are independent', () => {
  let state = setInfluence(createEldritchAtlas(), 'eater');
  ({state} = killMaps(state, 13));
  assert.equal(influenceProgress(state).nextInvitationId, 'writhing');
  state = setInfluence(state, 'exarch');
  ({state} = killMaps(state, 5));
  assert.equal(state.progress.eater, 13, 'switching keeps the other counter');
  assert.equal(state.progress.exarch, 5);
  state = setInfluence(state, 'eater');
  const {state: done, drops} = killMaps(state, 15);
  assert.deepEqual(drops, ['writhing', 'screaming']);
  assert.equal(done.progress.eater, 0);
  assert.equal(done.progress.exarch, 5);
});

test('a map opened under one influence counts for it after toggling away', () => {
  const state = setInfluence(createEldritchAtlas(), 'eater');
  const result = recordMapBossKill(state, {tier: 16, influence: 'exarch'});
  assert.equal(result.state.progress.exarch, 1);
  assert.equal(result.state.progress.eater, 0);
  assert.equal(result.state.influence, 'eater', 'selection itself is unchanged');
});

test('normalize sanitizes save data and wraps progress into the cycle', () => {
  const state = normalizeEldritchAtlas({
    influence: 'purple',
    progress: {exarch: 29, eater: -3},
    totalMaps: {exarch: 41.9},
    invitations: {polaric: 2.7, screaming: 'many'},
    defeated: {'searing-exarch': true, 'eater-of-worlds': 1},
    voidstones: {'omniscient-voidstone': true},
  });
  assert.equal(state.influence, null);
  assert.deepEqual(state.progress, {exarch: 1, eater: 0});
  assert.equal(state.totalMaps.exarch, 41);
  assert.equal(state.invitations.polaric, 2);
  assert.equal(state.invitations.screaming, 0);
  assert.equal(state.defeated['searing-exarch'], true);
  assert.equal(state.defeated['eater-of-worlds'], false);
  assert.equal(state.voidstones['omniscient-voidstone'], true);
  assert.deepEqual(normalizeEldritchAtlas(null), createEldritchAtlas());
});

test('altar offers exactly two choices from distinct categories, each up+down', () => {
  for (const influence of ['exarch', 'eater']) {
    for (let seed = 1; seed <= 40; seed++) {
      const altar = rollAltar(influence, seed);
      assert.equal(altar.influence, influence);
      assert.equal(altar.choices.length, 2);
      assert.notEqual(altar.choices[0].category, altar.choices[1].category);
      for (const choice of altar.choices) {
        assert.equal(choice.upside.category, choice.category);
        assert.equal(choice.downside.category, choice.category);
        for (const side of [choice.upside, choice.downside]) {
          assert.ok(side.text.length > 0 && !side.text.includes('{'), side.text);
          assert.ok(Object.values(side.stats).every(value => value > 0));
        }
      }
    }
  }
  assert.deepEqual(rollAltar('exarch', 7), rollAltar('exarch', 7), 'seeded roll is deterministic');
  assert.throws(() => rollAltar(null, 1), TypeError);
  assert.throws(() => rollAltar('exarch'), TypeError);
});

test('altar choices accumulate, upsides stack, downsides cannot repeat', () => {
  let run = createAltarRun('exarch');
  const first = rollAltar('exarch', 3);
  let result = chooseAltar(run, first, 0);
  assert.equal(result.ok, true);
  run = result.run;
  assert.deepEqual(result.effects, altarEffects(run));
  assert.ok(Object.keys(result.effects).length >= 2);
  // Same altar again: its downside is already active.
  result = chooseAltar(run, first, 0);
  assert.deepEqual([result.ok, result.reason], [false, 'downside-already-active']);
  assert.equal(result.run.choices.length, 1, 'rejected choice leaves run unchanged');
  // The other choice of the same altar is still takeable in this model,
  // and a fresh altar rolled excluding taken downsides never repeats one.
  const taken = run.choices.map(choice => choice.downside.id);
  for (let seed = 1; seed <= 20; seed++) {
    const altar = rollAltar('exarch', seed, {activeDownsideIds: taken});
    assert.ok(altar.choices.every(choice => !taken.includes(choice.downside.id)));
  }
  result = chooseAltar(run, rollAltar('eater', 3), 0);
  assert.deepEqual([result.ok, result.reason], [false, 'influence-mismatch']);
  result = chooseAltar(run, first, 5);
  assert.deepEqual([result.ok, result.reason], [false, 'invalid-choice']);
});

test('boss definitions pair invitations, arenas and 3.19 reward pools', () => {
  assert.deepEqual(Object.keys(ELDRITCH_BOSSES).sort(),
    ['black-star', 'eater-of-worlds', 'infinite-hunger', 'searing-exarch']);
  for (const boss of Object.values(ELDRITCH_BOSSES)) {
    const invitation = ELDRITCH_INVITATIONS[boss.invitationId];
    assert.equal(invitation.bossId, boss.id);
    assert.equal(invitation.influence, boss.influence);
    assert.equal(invitation.dropsAt,
      boss.pinnacle ? ELDRITCH_THRESHOLDS.pinnacleAt : ELDRITCH_THRESHOLDS.subBossAt);
    assert.ok(boss.rewards.guaranteedUnique.length >= 2);
  }
  const exarchPool = ELDRITCH_BOSSES['searing-exarch'].rewards.guaranteedUnique
    .map(entry => entry.nameEn);
  assert.deepEqual(exarchPool, ['Dawnbreaker', 'Dissolution of the Flesh'],
    'no Dawnstrider (3.20) or uber-only uniques in the regular pool');
  const eaterPool = ELDRITCH_BOSSES['eater-of-worlds'].rewards.guaranteedUnique
    .map(entry => entry.nameEn);
  assert.deepEqual(eaterPool,
    ['The Gluttonous Tide', 'Inextricable Fate', 'Melding of the Flesh']);
  assert.equal(ELDRITCH_BOSSES['searing-exarch'].level, 84);
  assert.equal(ELDRITCH_BOSSES['eater-of-worlds'].questLevel, 83);
});

test('invitation gates boss entry and is consumed exactly once', () => {
  let state = createEldritchAtlas();
  assert.equal(canEnterBoss(state, 'searing-exarch'), false);
  let result = consumeInvitation(state, 'searing-exarch');
  assert.deepEqual([result.ok, result.reason], [false, 'missing-invitation']);
  ({state} = killMaps(setInfluence(state, 'exarch'), 28));
  assert.equal(canEnterBoss(state, 'black-star'), true);
  assert.equal(canEnterBoss(state, 'searing-exarch'), true);
  assert.equal(canEnterBoss(state, 'eater-of-worlds'), false);
  result = consumeInvitation(state, 'searing-exarch');
  assert.equal(result.ok, true);
  assert.equal(result.state.invitations.incandescent, 0);
  assert.equal(result.state.invitations.polaric, 1, 'other invitations untouched');
  assert.equal(state.invitations.incandescent, 1, 'input state is not mutated');
  assert.throws(() => canEnterBoss(state, 'maven'), TypeError);
});

test('boss rewards: one guaranteed unique, extras by chance, voidstone once', () => {
  // rng pinned at 0: first pool entry, every additional drop succeeds.
  const lucky = rollBossRewards('searing-exarch', () => 0, {firstKill: true});
  assert.equal(lucky[0].nameEn, 'Dawnbreaker');
  assert.equal(lucky[0].guaranteed, true);
  assert.deepEqual(lucky.map(reward => reward.id),
    ['Dawnbreaker', 'exceptional-ember', 'eldritch-chaos', 'eldritch-exalt',
     'eldritch-annul', 'forbidden-flame', 'omniscient-voidstone']);
  assert.equal(lucky.find(reward => reward.id === 'forbidden-flame').kind, 'jewel');
  // rng pinned high: last pool entry, no additional drops, no voidstone.
  const dry = rollBossRewards('eater-of-worlds', () => .999);
  assert.deepEqual(dry.map(reward => reward.id), ['Melding of the Flesh']);
  // Quantity scales additional chances but cannot exceed certainty.
  const scaled = rollBossRewards('eater-of-worlds', () => .5, {quantityPct: 100000});
  assert.equal(scaled.length, 1 + ELDRITCH_BOSSES['eater-of-worlds'].rewards.additional.length);
  assert.deepEqual(rollBossRewards('black-star', 11), rollBossRewards('black-star', 11));
});

test('recordBossKill marks defeat and grants each voidstone only on first kill', () => {
  let state = createEldritchAtlas();
  let result = recordBossKill(state, 'searing-exarch', 5);
  assert.equal(result.firstKill, true);
  assert.equal(result.voidstone.id, 'omniscient-voidstone');
  assert.ok(result.rewards.some(reward => reward.kind === 'voidstone'));
  assert.equal(result.state.defeated['searing-exarch'], true);
  assert.equal(result.state.voidstones['omniscient-voidstone'], true);
  assert.equal(state.defeated['searing-exarch'], false, 'input state is not mutated');
  state = result.state;
  result = recordBossKill(state, 'searing-exarch', 5);
  assert.equal(result.firstKill, false);
  assert.equal(result.voidstone, null);
  assert.ok(!result.rewards.some(reward => reward.kind === 'voidstone'));
  result = recordBossKill(result.state, 'infinite-hunger', 5);
  assert.equal(result.firstKill, true);
  assert.equal(result.voidstone, null, 'sub-bosses drop no voidstone');
  assert.equal(result.rewards[0].kind, 'unique');
});
