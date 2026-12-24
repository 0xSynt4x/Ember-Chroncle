import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {
  TINCTURES, RETALIATIONS, chooseUtility, newUtility, resetUtility, restoreUtility, retaliationInfo,
  tickUtility, utilityHit, utilityKill, utilityView, updateUtilityView,
} from '../src/combat/combat-utility.mjs';
import {
  advanceGame, claimOffline, createGame, deserializeGame, generateItem, getStats, perform, runDummy, serializeGame,
} from '../src/core/engine.mjs';
import {exportBuild, importBuild} from '../src/core/builds.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {eldritchPool} from '../src/items/pob-eldritch.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';
import {gemRuntimeFor} from '../src/skills/gem-runtime.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);
const reload = s => deserializeGame(serializeGame(s));
const tick = (s, r, random = () => .99, record = () => {}) => tickUtility(s, r, .25, random, record);

function action(s, type, payload) {
  const outcome = perform(s, type, payload);
  assert.ok(outcome.ok, outcome.message);
}

function build(nodes = [], classId = 'duelist') {
  const s = createGame(classId, 161);
  s.level = 75;
  if (classId === 'duelist') s.equipment.offhand = generateItem(s, 1, 'normal', 'offhand');
  for (const id of nodes) action(s, 'allocate-path', {nodeId:`pob-${id}`});
  const stats = getStats(s);
  s.mana = stats.manaCap;
  s.playerHp = stats.maxHp;
  s.autoFlask = false;
  s.running = true;
  advanceGame(s, .25);
  Object.assign(s.enemy, {hp:1e7, maxHp:1e7, damage:1, interval:10});
  return s;
}

function choose(s, key, id) {
  const result = chooseUtility(s, key, id, getStats(s));
  assert.ok(result.ok, result.message);
}

test('the two retaliation gem tables use PoB mana, multipliers, cooldown and requirements at every level', async (t) => {
  const sourceUrl = new URL('../PathOfBuilding-dev/src/Data/Skills/act_str.lua', import.meta.url);
  if (!existsSync(sourceUrl)) { t.skip('local PoB source snapshot not present'); return; }
  const source = await readFile(sourceUrl, 'utf8');
  for (const gem of RETALIATIONS) {
    const id = gem.id[0].toUpperCase() + gem.id.slice(1);
    const block = source.split(`skills["${id}"] = {`)[1].split('\nskills[')[0];
    const rows = [...block.matchAll(/\[(\d+)\] = \{ (\d+), .*?baseMultiplier = ([.\d]+).*?cooldown = (\d+).*?levelRequirement = (\d+).*?Mana = (\d+)/g)].slice(0,20);
    assert.equal(rows.length,20);
    for (const [, index, radius, multiplier, cooldown, level, mana] of rows) {
      assert.deepEqual(gem.levels[index-1], [level, mana, multiplier, radius].map(Number));
      assert.equal(gem.cooldown, Number(cooldown));
    }
  }
});

test('a partial last tick drains only the active fraction and a switch preserves the shared cooldown', () => {
  const s = build([37425]);
  s.utility = newUtility();
  const r = getStats(s);
  choose(s, 'tincture', 'rosethorn');
  assert.ok(tick(s, r).changed);
  tick(s, r);
  assert.equal(s.utility.burn, 0);
  tick(s, r);
  assert.equal(s.utility.burn, 1);
  near(s.mana, r.maxMana * (1 - .01 * .05));
  choose(s, 'tincture', 'ironwood');
  near(s.utility.tinctureCooldown, 8 / 1.25);
  assert.equal(s.utility.burn, 0);
  choose(s, 'tincture', 'off');
  tick(s, r);
  choose(s, 'tincture', 'ironwood');
  near(s.utility.tinctureCooldown, 8 / 1.25 - .25);
  assert.equal(s.utility.active, false);
  restoreUtility(s);
});

test('tincture mana recovery, slower burn and avoiding a stack come from actual passives', () => {
  const s = build([11800,52030,26763]);
  s.utility = newUtility();
  choose(s, 'tincture', 'prismatic');
  const r = getStats(s);
  const interval = .7 / (1 - r.tinctureBurnReduction);
  let attempts = 0;
  const roll = () => ++attempts === 1 ? .14 : .16;
  s.mana = 5;
  tick(s, r, roll);
  near(s.mana, 5 + .15 * r.maxMana);
  utilityKill(s, r);
  near(s.mana, 5 + (.15 + r.tinctureManaOnKill) * r.maxMana);
  for (let i = 1; i < Math.ceil(2 * interval / .25); i++) {
    assert.equal(s.utility.burn, 0);
    tick(s, r, roll);
    assert.equal(attempts, Math.floor((i+1)*.25/interval + 1e-9));
  }
  assert.equal(s.utility.burn, 1);
  s.mana = .001;
  assert.ok(tick(s, r).changed);
  assert.equal(s.mana, 0);
  assert.equal(s.utility.active, false);
  utilityKill(s, r);
  assert.equal(s.mana, 0);
});

test('Bloodsoaked Blade drains maximum life down to one and never spends mana or interrupts shield recharge', () => {
  const s = build([13019]);
  s.utility = newUtility();
  choose(s, 'tincture', 'bloodSap');
  const r = getStats(s), mana = s.mana, lastDamageAt = s.lastDamageAt;
  assert.equal(r.bloodsoakedBlade, 1);
  for (let i = 0; i < 4; i++) tick(s, r);
  near(s.playerHp, r.maxHp - .3 * .01 * r.fullLife);
  assert.equal(s.mana, mana);
  s.playerHp = 1.25;
  tick(s, r);
  assert.equal(s.playerHp, 1);
  assert.equal(s.utility.active, false);
  assert.equal(s.lastDamageAt, lastDamageAt);
  near(s.utility.tinctureCooldown, 6);
});

test('Arsenal of Vengeance counts blocked and unblocked hits, expires without mana and grants another window at six', () => {
  const s = build([21210,16245,64257,44268]);
  s.utility = newUtility();
  choose(s, 'retaliation', 'crushingFist');
  const r = getStats(s), info = retaliationInfo(s, r);
  assert.equal(r.arsenalOfVengeance, 1);
  near(info.castTime, 1 / (r.weaponRate * .7 * (1 + r.attackSpeed + r.retaliationSpeed)));
  near(info.cooldown, 4 / (1 + r.retaliationCooldownRecovery));
  near(info.radius, 2.8 * Math.sqrt(1 + r.retaliationAreaPct));
  near(info.window, 2.4);
  for (let i = 0; i < 5; i++) utilityHit(s, r, true);
  assert.equal(s.utility.window, 0);
  utilityHit(s, r, false);
  near(s.utility.window, info.window);
  s.mana = 0;
  for (let i = 0; i < 10; i++) assert.equal(tick(s, r).busy, false);
  s.mana = r.manaCap;
  assert.equal(tick(s, r).busy, false);
  assert.equal(s.utility.casts, 0);
  for (let i = 0; i < 6; i++) utilityHit(s, r, false);
  assert.ok(tick(s, r).busy);
  near(s.mana, r.manaCap - info.cost);
  while (s.utility.castRemaining) tick(s, r);
  assert.equal(s.utility.casts, 1);
  assert.ok(s.utility.damage > 0);
  const cooldown = s.utility.cooldown;
  choose(s, 'retaliation', 'off');
  choose(s, 'retaliation', 'eviscerate');
  near(s.utility.cooldown, cooldown);
  assert.equal(s.utility.hits, 0);
  resetUtility(s);
  assert.equal(s.utility.cooldown, 0);
  assert.equal(s.utility.retaliation, 'eviscerate');
});

test('Eviscerate needs a sword or axe and a shield, hits twice, applies bleed and respects Ancestral Bond', () => {
  const s = build([42106,5203]);
  s.utility = newUtility();
  choose(s, 'retaliation', 'eviscerate');
  const r = getStats(s);
  const shield = s.equipment.offhand;
  s.equipment.offhand = null;
  utilityHit(s, r, true);
  assert.equal(s.utility.window, 0);
  s.equipment.offhand = shield;
  utilityHit(s, r, false);
  assert.equal(s.utility.window, 0);
  utilityHit(s, r, true);
  const records = [];
  const record = (enemy, kind, lost) => records.push([kind, lost]);
  const before = s.enemy.hp;
  for (let i = 0; i < 4; i++) tick(s, r, () => .99, record);
  assert.equal(records.length, 2);
  assert.deepEqual(records[0], records[1]);
  assert.equal(records[0][0], 'trigger');
  near(before - s.enemy.hp, records[0][1] * 2);
  assert.deepEqual(s.enemy.ailments.map(a => a.kind), ['bleed','bleed']);
  assert.ok(s.enemy.ailments.every(a => a.rate > 0 && a.remaining >= 5));
  resetUtility(s);
  action(s, 'allocate-path', {nodeId:'pob-41970'});
  const bonded = getStats(s);
  assert.equal(bonded.ancestralBond, 1);
  utilityHit(s, bonded, true);
  assert.equal(s.utility.window, 0);
  assert.equal(tick(s, bonded).busy, false);
});

test('a retaliation critical strike and stun start their own recent windows on impact', () => {
  const s = build([28878, 22702]);
  choose(s, 'retaliation', 'eviscerate');
  const r = getStats(s);
  s.enemy.hp = s.enemy.maxHp = 400;
  utilityHit(s, r, true);
  tick(s, r, () => 0);
  const start = s.elapsed;
  assert.equal(s.recent.retaliation, start);
  assert.equal(s.recent.crit, undefined);
  assert.equal(s.recent.stunEnemy, undefined);
  for (let i = 0; i < 5 && !s.utility.casts; i++) {
    s.elapsed += .25;
    tick(s, r, () => 0);
  }
  assert.ok(s.enemy.stun > 0);
  assert.equal(s.recent.retaliation, start);
  assert.equal(s.recent.hitEnemy, s.elapsed);
  assert.equal(s.recent.crit, s.elapsed);
  assert.equal(s.recent.stunEnemy, s.elapsed);
  near(getStats(s).block, r.block + .05);
});

test('fire-only and lightning-only passives suppress incompatible damage and secondary effects on both waves', () => {
  for (const node of [63903,40351]) {
    const s = build([node]);
    choose(s, 'retaliation', 'eviscerate');
    const r = getStats(s);
    utilityHit(s, r, true);
    const before = s.enemy.hp, mana = s.mana;
    for (let i = 0; i < 4; i++) {
      const step = tick(s, r, () => assert.fail('no roll for a blocked damage type'), () => assert.fail('no allowed hit to record'));
      assert.equal(step.busy, false);
    }
    assert.equal(s.mana, mana);
    assert.equal(s.utility.casts, 0);
    assert.equal(s.utility.cooldown, 0);
    assert.equal(s.utility.window, 1);
    assert.equal(s.utility.damage, 0);
    assert.equal(s.enemy.hp, before);
    assert.equal(s.recent.retaliation, undefined);
    assert.equal(s.recent.hitEnemy, undefined);
    assert.deepEqual(s.enemy.ailments, []);
    assert.equal(s.enemy.stun, 0);
  }
});

test('Voracious Flame permits fire added as a fraction of physical damage and uses a one-second base ignite', () => {
  const s = build([63903,25168,8624]);
  choose(s, 'retaliation', 'eviscerate');
  const r = getStats(s);
  assert.ok(r.extraPhysFire > 0 && r.igniteDurationPct > 0);
  utilityHit(s, r, true);
  for (let i = 0; i < 4; i++) tick(s, r, () => 0);
  assert.ok(s.utility.damage > 0);
  assert.deepEqual(s.enemy.ailments.map(a => a.kind), ['ignite','ignite']);
  for (const effect of s.enemy.ailments) near(effect.remaining, 1 + r.igniteDurationPct);
});

test('action speed on eldritch boots shortens the actual retaliation windup independently of cooldown', () => {
  const s = build([15226]);
  choose(s, 'retaliation', 'eviscerate');
  const before = retaliationInfo(s, getStats(s));
  const boots = generateItem(s, 1, 'normal', 'boots');
  const mod = eldritchPool('boots', 'ember', 1).find(entry => entry.id === 'ActionSpeedImplicitEldritchImplicit1');
  const roll = mod.ranges[0].min;
  boots.eldritch.ember = {id:mod.id, rolls:[roll]};
  s.inventory.push(boots);
  action(s, 'equip', {id:boots.id});
  const loaded = reload(s);
  const stats = getStats(loaded);
  near(stats.actionSpeedPct, roll / 100);
  const after = retaliationInfo(loaded, stats);
  near(after.castTime, before.castTime / (1 + roll / 100));
  near(after.cooldown, before.cooldown);
  utilityHit(loaded, stats, true);
  tick(loaded, stats);
  near(loaded.utility.castRemaining, after.castTime - .25);
});

test('PoB 48823 compresses all three retaliation ailments without changing their total damage', () => {
  const s = build([25168, 1648, 48823]);
  choose(s, 'retaliation', 'eviscerate');
  const base = structuredClone(s);
  base.currency.regret = 1;
  action(base, 'refund-node', {nodeId:'pob-48823'});
  for (const state of [s, base]) {
    const stats = getStats(state);
    utilityHit(state, stats, true);
    for (let i = 0; i < 4; i++) tick(state, stats, () => 0);
    assert.deepEqual(state.enemy.ailments.map(a => a.kind), ['bleed','poison','ignite','bleed','poison','ignite']);
  }
  const loaded = reload(s);
  for (const [i, effect] of loaded.enemy.ailments.entries()) {
    const original = base.enemy.ailments[i];
    near(effect.rate, original.rate * 1.1);
    near(effect.remaining, original.remaining / 1.1);
    near(effect.rate * effect.remaining, original.rate * original.remaining);
  }
});

test('PoB 42686 extends retaliation ignites while poison and bleeding keep their own durations', () => {
  const s = build([25168, 1648, 42686]);
  choose(s, 'retaliation', 'eviscerate');
  const stats = getStats(s);
  near(stats.elementalAilmentDurationPct, .2);
  utilityHit(s, stats, true);
  for (let i = 0; i < 4; i++) tick(s, stats, () => 0);
  const effects = reload(s).enemy.ailments;
  assert.deepEqual(effects.map(a => a.kind), ['bleed','poison','ignite','bleed','poison','ignite']);
  for (const effect of effects) {
    const seconds = {bleed:5, poison:2, ignite:4}[effect.kind];
    const extra = effect.kind === 'ignite' ? .2 : 0;
    near(effect.remaining, seconds * (1 + stats[effect.kind+'DurationPct'] + extra));
  }
});

test('Roiling Tempest scales both ends of added lightning before averaging each Eviscerate wave', () => {
  const s = build([40351]);
  const ring = generateItem(s, 75, 'normal', 'ring1');
  ring.rarity = 'magic';
  ring.prefixes.push(makePobMod(ring, 'AddedLightningDamage8', () => .99999));
  s.equipment.ring1 = ring;
  choose(s, 'retaliation', 'eviscerate');
  const r = getStats(s);
  assert.deepEqual([r.attackLightningMin, r.attackLightningMax], [6, 61]);
  const mean = (6 * .5 + 61 * 1.25) / 2;
  const expected = mean * retaliationInfo(s, r).multiplier * (1 + r.retaliationBase.damagePct + r.strength * .002);
  utilityHit(s, r, true);
  for (let i = 0; i < 4; i++) tick(s, r);
  near(s.utility.damage, 2 * expected);
  assert.deepEqual(s.enemy.ailments, []);
});

test('skills panel exposes real levels and effect values, and refreshes timers and newly available buttons', () => {
  const s = build([53882]);
  s.utility = newUtility();
  choose(s, 'tincture', 'prismatic');
  const r = getStats(s);
  const text = utilityView(s, r);
  assert.match(text, /元素伤害 \+89.25%/);
  assert.equal(text.match(/data-action="tincture"/g).length, TINCTURES.length+1);
  assert.equal(text.match(/data-action="retaliation"/g).length, RETALIATIONS.length+1);
  const field = {dataset:{utility:'tincture'}};
  const button = {disabled:true, dataset:{action:'retaliation',id:'crushingFist'}};
  const panel = {querySelectorAll:selector => selector === '[data-utility]' ? [field] : [button]};
  const previous = globalThis.document;
  try {
    globalThis.document = {getElementById:id => id === 'utility-panel' ? panel : null};
    for (let i = 0; i < 3; i++) tick(s, r);
    updateUtilityView(s, r);
    assert.match(field.textContent, /魔力灼烧 1 层/);
    assert.equal(button.disabled, false);
    assert.equal(button.textContent, '粉碎之拳');
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test('real auto combat enables a tincture only for melee weapons and a matching attack gains the scaled implicit', () => {
  const novice = createGame('duelist', 161);
  assert.deepEqual(novice.utility, newUtility());
  assert.equal(perform(novice, 'tincture', {id:'ironwood'}).ok, false);
  assert.equal(perform(novice, 'retaliation', {id:'eviscerate'}).ok, false);
  const bow = build([], 'ranger');
  action(bow, 'tincture', {id:'rosethorn'});
  advanceGame(bow, .5);
  assert.equal(bow.utility.uses, 0);
  const s = build([53882], 'templar');
  const base = getStats(s);
  action(s, 'tincture', {id:'prismatic'});
  advanceGame(s, .25);
  const active = getStats(s);
  assert.equal(s.utility.uses, 1);
  near(active.elementalDamagePct - base.elementalDamagePct, .85 * (1 + base.tinctureEffectPct));
  assert.ok(active.damageParts.lightning > base.damageParts.lightning);
  action(s, 'tincture', {id:'off'});
  near(getStats(s).damageParts.lightning, base.damageParts.lightning);
});

test('a blocked attack starts a real cast, saves mid-windup and retains only chosen IDs in a shared build', () => {
  const s = build();
  action(s, 'tincture', {id:'rosethorn'});
  action(s, 'retaliation', {id:'eviscerate'});
  s.enemyTimer = s.enemy.interval;
  s.attackTimer = 0;
  s.seed = 11928;
  advanceGame(s, .25);
  assert.equal(s.utility.window, 2);
  const mana = s.mana;
  advanceGame(s, .25);
  assert.ok(s.utility.castRemaining > 0);
  near(s.mana, mana - 10);
  const resumed = reload(s);
  assert.deepEqual(resumed.utility, s.utility);
  const box = importBuild(exportBuild(s));
  assert.deepEqual(box.utility, {...newUtility(), tincture:'rosethorn', retaliation:'eviscerate'});
  advanceGame(s, .5);
  advanceGame(resumed, .5);
  assert.deepEqual(resumed.utility, s.utility);
  assert.equal(resumed.utility.casts, 1);
  assert.equal(resumed.actionCount, 0);
  assert.equal(resumed.enemy.ailments.length, 2);
  assert.ok(resumed.utility.damage > 0);
  near(resumed.enemy.directDamage, resumed.utility.damage);
  assert.equal(resumed.enemy.cullDamage, 0);
  assert.deepEqual(reload(resumed).utility, resumed.utility);
});

test('PoB 59976 starts its four seconds of block at payment and tracks the later hit across saves', () => {
  const s = build([59976]);
  action(s, 'retaliation', {id:'eviscerate'});
  const base = getStats(s);
  utilityHit(s, base, true);
  assert.equal(s.recent.retaliation, undefined);
  advanceGame(s, .25);
  const start = s.elapsed;
  assert.ok(s.utility.castRemaining > 0);
  assert.equal(s.recent.retaliation, start);
  assert.equal(s.recent.hitEnemy, undefined);
  near(getStats(s).block, base.block + .1);
  near(getStats(s).spellBlock, base.spellBlock + .1);
  const resumed = reload(s);
  advanceGame(resumed, .5);
  assert.equal(resumed.utility.casts, 1);
  assert.equal(resumed.recent.hitEnemy, resumed.elapsed);
  assert.equal(resumed.recent.retaliation, start);
  advanceGame(resumed, 3.25);
  near(getStats(resumed).block, base.block + .1);
  near(getStats(resumed).spellBlock, base.spellBlock + .1);
  advanceGame(resumed, .25);
  near(getStats(resumed).block, base.block);
  near(getStats(resumed).spellBlock, base.spellBlock);
  const away = reload(s);
  claimOffline(away, 4);
  for (let i = 0; i < 16; i++) advanceGame(s, .25);
  for (const candidate of [s, away]) {
    assert.deepEqual(candidate.recent, resumed.recent);
    assert.deepEqual(candidate.utility, resumed.utility);
    assert.equal(candidate.enemy.hp, resumed.enemy.hp);
  }
});

test('a block during a warcry gives retaliation exclusive cast time and a dummy creates no new blocks', () => {
  const s = build();
  equipGemAttributes(s);
  s.mana = getStats(s).manaCap;
  action(s, 'retaliation', {id:'eviscerate'});
  action(s, 'warcry', {id:'intimidating'});
  const r = getStats(s);
  s.enemyTimer = s.enemy.interval;
  const activeGem = equippedGemGroups(s).flatMap(group => group.active)[0];
  assert.ok(activeGem?.instance);
  const gemInstanceId = activeGem.instance.id;
  const runtime = gemRuntimeFor(s, gemInstanceId);
  runtime.actionTimer = 0;
  runtime.castCount = 0;
  s.seed = 11928;
  advanceGame(s, .25);
  const remaining = s.warcries.castRemaining;
  assert.ok(remaining > 0);
  assert.equal(s.utility.window, 2);
  near(s.mana, r.manaCap - 19);
  advanceGame(s, .25);
  assert.ok(s.utility.castRemaining > 0);
  near(s.warcries.castRemaining, remaining);
  near(s.mana, r.manaCap - 19 - 10 + .25 * r.manaRegen);
  const resumed = reload(s);
  const options = {seconds:30, boss:true, full:false};
  const withoutRetaliation = structuredClone(s);
  action(withoutRetaliation, 'retaliation', {id:'off'});
  assert.deepEqual(runDummy(s, options), runDummy(withoutRetaliation, options));
  assert.deepEqual(s.utility, resumed.utility);
  assert.deepEqual(s.warcries, resumed.warcries);
  advanceGame(resumed, .5);
  assert.equal(resumed.utility.casts, 1);
  assert.ok(resumed.utility.damage > 0);
  near(resumed.warcries.castRemaining, remaining);
  assert.equal(resumed.warcries.casts, 0);
  advanceGame(resumed, .5);
  assert.equal(resumed.warcries.casts, 1);
  assert.equal(gemRuntimeFor(resumed, gemInstanceId).actionTimer, 0);
  assert.equal(gemRuntimeFor(resumed, gemInstanceId).castCount, 0);
  near(resumed.mana, r.manaCap - 19 - 10 + 1.25 * r.manaRegen);
  advanceGame(resumed, .25);
  assert.equal(gemRuntimeFor(resumed, gemInstanceId).actionTimer, .25);
  assert.equal(gemRuntimeFor(resumed, gemInstanceId).castCount, 0);
});

test('frozen utility ticks pause retaliation casts while retaliation timers and tinctures continue', () => {
  const s = build();
  choose(s, 'tincture', 'rosethorn');
  choose(s, 'retaliation', 'eviscerate');
  const r = getStats(s);
  const info = retaliationInfo(s, r);
  utilityHit(s, r, true);

  tickUtility(s, r, .25, () => .99, () => {}, true);
  near(s.utility.window, info.window - .25);
  assert.equal(s.utility.castRemaining, 0);
  assert.equal(s.utility.casts, 0);
  assert.equal(s.utility.uses, 1);
  assert.equal(s.recent.retaliation, undefined);

  tick(s, r);
  assert.ok(s.utility.castRemaining > 0);
  const remaining = s.utility.castRemaining;
  tickUtility(s, r, .25, () => .99, () => {}, true);
  near(s.utility.castRemaining, remaining);
  assert.equal(s.utility.casts, 0);

  while (s.utility.castRemaining) tick(s, r);
  assert.equal(s.utility.casts, 1);
  utilityHit(s, r, true);
  const window = s.utility.window, cooldown = s.utility.cooldown;
  tickUtility(s, r, .25, () => .99, () => {}, true);
  near(s.utility.window, window - .25);
  near(s.utility.cooldown, cooldown - .25);
  assert.equal(s.utility.castRemaining, 0);
});

test('pausing freezes both mechanics, and offline, fast-forward and quarter-second combat agree', () => {
  const s = build([21210,26763,52030,11800,16245,64257]);
  action(s, 'tincture', {id:'bloodSap'});
  action(s, 'retaliation', {id:'crushingFist'});
  s.enemy.interval = .5;
  advanceGame(s, 1.5);
  assert.ok(s.utility.hits > 0 && s.utility.burn > 0);
  s.running = false;
  const before = structuredClone(s.utility);
  advanceGame(s, 20);
  claimOffline(s, 20);
  assert.deepEqual(s.utility, before);
  s.running = true;
  const steps = reload(s), offline = structuredClone(s);
  advanceGame(s, 60);
  claimOffline(offline, 60);
  for (let i = 0; i < 240; i++) advanceGame(steps, .25);
  assert.ok(s.utility.casts > 5 && s.utility.uses > 1 && s.utility.damage > 0);
  for (const candidate of [steps, offline]) {
    assert.deepEqual(candidate.utility, s.utility);
    assert.equal(candidate.seed, s.seed);
    assert.equal(candidate.enemy.hp, s.enemy.hp);
    assert.equal(candidate.mana, s.mana);
    assert.equal(candidate.playerHp, s.playerHp);
  }
});

test('invalid IDs, fabricated progress, impossible cooldowns and unavailable levels fail on load', () => {
  const s = createGame('duelist', 161);
  for (const fields of [{tincture:'fake'}, {retaliation:'eviscerate'}, {active:true}, {burn:1},
    {hits:6}, {window:1}, {uses:2,tinctureCooldown:11}, {casts:1,cooldown:5}, {damage:10}, {burnProgress:1}]) {
    const copy = structuredClone(s);
    Object.assign(copy.utility, fields);
    assert.throws(() => reload(copy), /酊剂|反击/);
  }
});
