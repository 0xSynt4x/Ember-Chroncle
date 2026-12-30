import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame, createGame, deserializeGame, generateItem, getStats, perform, serializeGame} from '../src/core/engine.mjs';
import {effectiveGemQuality, supportBonuses} from '../src/core/systems.mjs';
import {ITEM_BASES, applyBase} from '../src/items/item-bases.mjs';
import {linkSupports, setGemInstanceProgress} from './support-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {noteInspirationMana, noteResonanceHit, currentResonance} from '../src/skills/support-state.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// Batch 5 support wiring: real condition state (bleeding / inspiration /
// resonance / enemy low life), Point Blank distance ramp, Empower/Enhance
// on the main path, hand-authored support channel fixes, Decay on hit.
function setup(ids, {cls = 'witch', seed = 99} = {}) {
  const s = createGame(cls, seed);
  s.level = 100; equipGemAttributes(s); s.zoneId = s.highestZone = 6;
  const skillId = Array.isArray(ids[0]) ? ids[0][0] : ids[0];
  s.skillId = skillId;
  // Legal weapon for the skill under test.
  const weaponName = ['split', 'poison'].includes(skillId) ? 'Crude Bow'
    : skillId === 'double' ? 'Rusted Sword' : null;
  if (weaponName) {
    const base = ITEM_BASES.find(entry => entry.english === weaponName);
    const item = generateItem(s, 90, 'normal', base.slot, base.weaponType);
    applyBase(item, base);
    s.inventory.push(item);
    const equipped = perform(s, 'equip', {id: item.id, slot: 'weapon'});
    assert.ok(equipped.ok, equipped.message);
  }
  s.skillId = skillId;
  if (!Object.values(s.gemInstances).some(i => i.definitionId === skillId))
    createGemInstance(s, skillId);
  linkSupports(s, ids.slice(1).map(entry => Array.isArray(entry) ? entry[0] : entry));
  const gems = {};
  for (const entry of ids) {
    const [id, level, quality] = Array.isArray(entry) ? entry : [entry, 20, 0];
    gems[id] = setGemInstanceProgress(s, id, {level, quality});
  }
  s.running = true;
  advanceGame(s, .25);
  assert.ok(s.enemy);
  Object.assign(s.enemy, {hp: 1e12, maxHp: 1e12, damage: 0, interval: 10});
  s.playerHp = getStats(s).maxHp;
  s.mana = getStats(s).manaCap;
  return {s, gems};
}
const near = (actual, expected, eps = .02) =>
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~= ${expected}`);

test('Bloodlust only applies against a bleeding enemy and cannot bleed', () => {
  const {s} = setup(['double', 'pob-support-bloodlust'], {cls: 'warrior'});
  const dry = getStats(s).dps;
  assert.ok(supportBonuses(s, getStats(s)).cannotBleed);
  s.enemy.ailments = [{kind: 'bleed', rate: 1, remaining: 5}];
  const bleeding = getStats(s).dps;
  assert.ok(bleeding > dry * 1.2, `bleeding ${bleeding} vs dry ${dry}`);
});

test('Executioner (Behead) only applies at or below half enemy life', () => {
  const {s} = setup(['double', 'pob-support-behead'], {cls: 'warrior'});
  const full = getStats(s).dps;
  s.enemy.hp = s.enemy.maxHp * .5;
  const low = getStats(s).dps;
  assert.ok(low > full * 1.3, `low ${low} vs full ${full}`);
});

test('Inspiration charges come from real mana spent and reset at threshold', () => {
  const {s} = setup(['fireball', 'pob-support-inspiration']);
  for (let i = 0; i < 6; i++) { s.mana = getStats(s).manaCap; advanceGame(s, 1); }
  assert.ok(s.supportState.inspirationCharges > 0, 'casting grants charges');
  const charged = supportBonuses(s, getStats(s));
  s.supportState.inspirationCharges = 0;
  s.supportState.inspirationUntil = 0;
  const empty = supportBonuses(s, getStats(s));
  assert.ok(charged.more.elemental > empty.more.elemental, 'charges grant elemental more');
  // Threshold: level 20 spends 800 mana total, then all charges are lost.
  const rule = {threshold: 800, durationPct: 0};
  s.supportState.inspirationCharges = 0;
  s.supportState.inspirationManaSpent = 0;
  s.supportState.inspirationUntil = 0;
  for (let i = 0; i < 4; i++) noteInspirationMana(s, rule, 100);
  assert.equal(s.supportState.inspirationCharges, 4);
  noteInspirationMana(s, rule, 400);
  assert.equal(s.supportState.inspirationCharges, 0);
  assert.equal(s.supportState.inspirationManaSpent, 0);
  // Expiry drops charges and the spent counter.
  noteInspirationMana(s, rule, 100);
  s.elapsed += 11;
  noteInspirationMana(s, rule, 100);
  assert.equal(s.supportState.inspirationCharges, 1);
  assert.equal(s.supportState.inspirationManaSpent, 100);
});

test('Trinity resonance builds from highest-element hits and penetrates', () => {
  const {s} = setup(['fireball', 'pob-support-trinity']);
  for (let i = 0; i < 4; i++) { s.mana = getStats(s).manaCap; advanceGame(s, 1); }
  const values = currentResonance(s, 'resonance');
  assert.ok(values.cold > 0 && values.lightning > 0, JSON.stringify(values));
  assert.equal(values.fire, 0);
  // All three at 50: lowest-resonance more plus 16% penetration at lv20.
  s.supportState.resonance = {values: {fire: 50, cold: 50, lightning: 50},
    gainUntil: {}, updatedAt: s.elapsed};
  const bonuses = supportBonuses(s, getStats(s));
  assert.ok(bonuses.more.elemental > 1.25, `elemental more ${bonuses.more.elemental}`);
  near(bonuses.penetration.fire, .16, .001);
  near(getStats(s).firePenetration, .16, .001);
  // Physical highest grants nothing; tied elements grant only the third.
  const fresh = setup(['fireball', 'pob-support-trinity']).s;
  noteResonanceHit(fresh, 'resonance', ['physical']);
  fresh.elapsed += 2;
  assert.deepEqual(currentResonance(fresh, 'resonance'),
    {fire: 0, cold: 0, lightning: 0});
  noteResonanceHit(fresh, 'resonance', ['fire', 'cold']);
  fresh.elapsed += 2;
  const tied = currentResonance(fresh, 'resonance');
  assert.equal(tied.lightning, 50);
  assert.equal(tied.fire, 0);
});

test('Point Blank support follows enemy distance, never defaults to max', () => {
  const {s} = setup(['split', 'pob-support-point-blank'], {cls: 'ranger'});
  s.enemy.distance = 5;
  const close = supportBonuses(s, getStats(s)).projectileMore;
  s.enemy.distance = 35;
  const neutral = supportBonuses(s, getStats(s)).projectileMore;
  s.enemy.distance = 120;
  const far = supportBonuses(s, getStats(s)).projectileMore;
  near(close, 1.3, .001);
  near(neutral, 1, .001);
  near(far, .7, .001);
  s.enemy = null;
  near(supportBonuses(s, getStats(s)).projectileMore, 1, .001);
});

test('Empower raises the main skill effect level, not its requirement', () => {
  const plain = setup(['fireball']).s;
  const {s} = setup(['fireball', ['pob-support-empower', 3]]);
  assert.equal(getStats(plain).gemLevel, 20);
  assert.equal(getStats(s).gemLevel, 22);
  assert.ok(getStats(s).damage > getStats(plain).damage);
});

test('Enhance raises the main skill quality on the main path', () => {
  const {s} = setup(['fireball', ['pob-support-enhance', 3]]);
  assert.equal(effectiveGemQuality(s, 'fireball', getStats(s)), 16);
});

test('hand-authored support channels match their PoB rows', () => {
  // Faster Projectiles: increased projectile damage + projectile speed.
  let {s} = setup(['split', ['projectiles', 20, 20]], {cls: 'ranger'});
  let bonuses = supportBonuses(s, getStats(s));
  near(bonuses.increased.projectile, .29, .001);
  near(bonuses.projectileMore, 1, .001);
  near(bonuses.projectileSpeedPct, .69 + .1, .001);
  // Quality channels: attack speed / crit multiplier / cast speed.
  const qualityDelta = (ids, read, cls) => {
    const zero = setup([...ids.slice(0, 1), [ids[1], 20, 0]], {cls}).s;
    const twenty = setup([...ids.slice(0, 1), [ids[1], 20, 20]], {cls}).s;
    return read(supportBonuses(twenty, getStats(twenty)))
      - read(supportBonuses(zero, getStats(zero)));
  };
  near(qualityDelta(['double', 'haste'], b => b.attackSpeed, 'warrior'), .1, .001);
  near(qualityDelta(['double', 'crit-damage'], b => b.multi, 'warrior'), .1, .001);
  near(qualityDelta(['fireball', 'faster-casting'], b => b.castSpeed), .1, .001);
  // Burning Damage quality is increased burning (ignite pool).
  near(qualityDelta(['fireball', 'burning-damage'], b => b.increased.ignite), .1, .001);
  // Hypothermia: cold DoT more + chill duration quality.
  ({s} = setup(['fireball', ['hypothermia', 20, 20]]));
  bonuses = supportBonuses(s, getStats(s));
  near(bonuses.dotTyped.cold, 1.29, .001);
  near(bonuses.chill.durationPct, .3, .001);
  // Duration: increased pool and more pool are order independent.
  const a = setup(['poison', 'more-duration', 'less-duration'], {cls: 'ranger'}).s;
  const b = setup(['poison', 'less-duration', 'more-duration'], {cls: 'ranger'}).s;
  near(supportBonuses(a, getStats(a)).duration, 1.64 * .51, .01);
  near(supportBonuses(b, getStats(b)).duration,
    supportBonuses(a, getStats(a)).duration, .001);
});

test('Decay is inflicted on hit for 8s, single instance, panel rate', () => {
  const {s} = setup(['fireball', 'pob-support-decay']);
  const panel = getStats(s).dotDpsParts.decay;
  assert.ok(panel > 843, `scaled panel decay ${panel}`);
  for (let i = 0; i < 4; i++) { s.mana = getStats(s).manaCap; advanceGame(s, 1); }
  const decays = (s.enemy.ailments || []).filter(a => a.kind === 'decay' && a.decaySupport);
  assert.equal(decays.length, 1);
  assert.ok(decays[0].remaining <= 8 && decays[0].remaining > 0);
  assert.ok(decays[0].rate > panel * .7 && decays[0].rate < panel * 1.3,
    `rate ${decays[0].rate} vs panel ${panel}`);
});

test('support state survives save and load', () => {
  const {s} = setup(['fireball', 'pob-support-trinity']);
  s.supportState.inspirationCharges = 3;
  s.supportState.inspirationManaSpent = 120;
  s.supportState.inspirationUntil = s.elapsed + 5;
  s.supportState.resonance.values = {fire: 10, cold: 20, lightning: 30};
  s.supportState.resonance.updatedAt = s.elapsed;
  Object.assign(s.enemy, {hp: 1000, maxHp: 1000});
  const restored = deserializeGame(serializeGame(s));
  assert.equal(restored.supportState.inspirationCharges, 3);
  assert.equal(restored.supportState.resonance.values.cold, 20);
});
