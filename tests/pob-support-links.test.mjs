import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {GEM_LEVEL_SOURCE_SHA256, GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {
  POB_SUPPORT_SECONDARY, POB_SUPPORT_SUPERSEDES, POB_SUPPORT_WEAPONS,
  POB_SUPPORT_GEM_ONLY, POB_SUPPORT_TRIGGERS,
} from '../src/skills/pob-support-link-rules.mjs';
import {pobSupportEligible, resolvePobSupportGroup} from '../src/skills/pob-support-eligibility.mjs';
import {pobLinkedSupportBonuses, pobSupportRuntimeEffect, resolvePobSupportLoadout} from '../src/skills/pob-support-runtime.mjs';
import {pobSupportCostInfo, pobSupportReservation} from '../src/skills/pob-support-cost.mjs';
import {pobSupportAura, pobSupportMinion} from '../src/skills/pob-support-actions.mjs';
import {advancePobSupportEvent} from '../src/skills/pob-support-events.mjs';

const current = POB_SUPPORT_GEMS.filter(row => row.phaseStatus === 'in-scope');
// The locked PoB source snapshot is local-only (not in the repo); source
// declaration checks skip when it is absent and run unchanged when present.
const pobSourcePresent = [...new Set(current.map(row => row.source))]
  .every(source => existsSync(new URL('../PathOfBuilding-dev/src/Data/' + source, import.meta.url)));
const sources = new Map();
function declaration(row, effectId = row.effectId) {
  const path = 'PathOfBuilding-dev/src/Data/' + row.source;
  if (!sources.has(path)) {
    const text = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
    assert.equal(createHash('sha256').update(text).digest('hex'), GEM_LEVEL_SOURCE_SHA256[path], path);
    sources.set(path, text);
  }
  const raw = sources.get(path).split('skills["' + effectId + '"] = {')[1];
  assert.ok(raw, effectId);
  return raw.split('\n}')[0];
}

function section(raw, name) {
  return raw.split(name + ' = {')[1]?.split(/\r?\n\s*},\s*\r?\n/)[0] ?? '';
}

function sourcePairs(raw, name) {
  return Object.fromEntries([...section(raw, name).matchAll(/\{ "([^"]+)", (-?[\d.]+) }/g)]
    .map(match => [match[1], Number(match[2])]));
}

test('locked PoB granted effects specify the exact replacement, weapon, gem-only and trigger rules', t => {
  if (!pobSourcePresent) { t.skip('local PoB source snapshot not present'); return; }
  for (const row of current) {
    const meta = declaration(row).split('statDescriptionScope')[0];
    const effect = row.effectId;
    assert.equal(POB_SUPPORT_SUPERSEDES[effect], meta.match(/plusVersionOf = "(.*?)"/)?.[1], effect);
    const weaponTypes = meta.split('weaponTypes = {')[1]?.split('}')[0] ?? '';
    const weapons = [...weaponTypes.matchAll(/\["(.*?)"\] = true/g)].map(match => match[1]);
    assert.deepEqual(POB_SUPPORT_WEAPONS[effect] ?? [], weapons, effect);
    assert.equal(POB_SUPPORT_GEM_ONLY.has(effect), meta.includes('supportGemsOnly = true'), effect);
    assert.equal(POB_SUPPORT_TRIGGERS.has(effect), meta.includes('isTrigger = true'), effect);
  }
});

for (const [effect, secondary] of Object.entries(POB_SUPPORT_SECONDARY)) {
  test(effect + ' uses its locked second support effect at every level', t => {
    const row = current.find(item => item.effectId === effect);
    // Trigger/reservation supports are deferred as whole archetypes from
    // completion scope (2026-12-25); the already-built runtime stays
    // phase in-scope, so only the completion status is deferred.
    assert.equal(row.completionStatus, 'deferred', effect);
    assert.match(row.completionReason, /^(trigger|reservation)-support-deferred$/, effect);
    assert.equal(row.sourceFields.secondaryEffectId, secondary.effectId);
    if (!pobSourcePresent) { t.skip('local PoB source snapshot not present'); return; }
    const raw = declaration(row, secondary.effectId);
    assert.ok(raw.includes('support = true'));
    for (const field of ['requireSkillTypes', 'excludeSkillTypes', 'addSkillTypes']) {
      const line = raw.split(field + ' = {')[1].split('}')[0];
      assert.deepEqual(secondary[field], [...line.matchAll(/SkillType\.(\w+)/g)].map(match => match[1]));
    }
    assert.equal(Boolean(secondary.isTrigger), raw.includes('isTrigger = true'));
    assert.equal(Boolean(secondary.ignoreMinionTypes), raw.includes('ignoreMinionTypes = true'));
    assert.deepEqual(secondary.qualityStats ?? {}, sourcePairs(raw, 'qualityStats'));
    assert.deepEqual(secondary.constantStats ?? {}, sourcePairs(raw, 'constantStats'));
    const stats = [...section(raw, 'stats').matchAll(/"([^"]+)"/g)].map(match => match[1]);
    assert.deepEqual([secondary.stat, ...secondary.flags].filter(Boolean), stats.filter(stat => !stat.includes('pvp')));
    const lines = raw.split('levels = {')[1].split('\n').filter(line => line.includes('levelRequirement'));
    assert.equal(lines.length, 40);
    for (const [index, line] of lines.entries()) {
      const result = pobSupportRuntimeEffect(row.id, index + 1, 13, null, 'secondary');
      assert.equal(result.effectId, secondary.effectId);
      const number = key => {
        const value = line.match(new RegExp(key + ' = ([0-9.]+)'))?.[1];
        return value === undefined ? undefined : Number(value);
      };
      assert.equal(result.manaMultiplier, number('manaMultiplier') ?? null);
      assert.equal(result.cooldown, number('cooldown'));
      assert.equal(result.storedUses, number('storedUses'));
      assert.equal(result.levelRequirement, number('levelRequirement'));
      if (secondary.stat) assert.equal(result.values[secondary.stat], Number(line.match(/= \{ (-?\d+),/)[1]));
    }
  });
}

test('current active catalog supplies real qualifying types except the three user-deferred banner hosts', () => {
  const active = POB_ACTIVE_GEMS.filter(row => row.phaseStatus === 'in-scope' && row.category !== 'support-hybrid');
  const missing = current.filter(support => !active.some(row => pobSupportEligible(GEM_LEVEL_DATA[support.id],
    row.skillTypes, GEM_LEVEL_DATA[row.id]?.sourceSkillDefinition)));
  assert.deepEqual(missing.map(row => row.effectId), ['SupportBloodsoakedBanner']);
  const banners = POB_ACTIVE_GEMS.filter(row => row.skillTypes.includes('Banner'));
  assert.equal(banners.length, 3);
  assert.ok(banners.every(row => row.phaseStatus === 'user-deferred'));
});

function pair(driver, payload, id, level = 20) {
  const actives = [driver, payload].map(definitionId => ({definitionId, instanceId: definitionId + '-instance'}));
  const support = {definitionId: 'pob-support-' + id, instanceId: 'source', effectiveLevel: level, quality: 20};
  const [first, second] = resolvePobSupportGroup(actives, [support]);
  assert.equal(first.links[0].role, 'primary');
  assert.equal(second.links[0].role, 'secondary');
  return [pobLinkedSupportBonuses(first.links), pobLinkedSupportBonuses(second.links)];
}

test('Cast on Critical Strike pays separately for the attack and spell, with a 150ms target cooldown', () => {
  const [attack, spell] = pair('heavy', 'fireball', 'cast-on-critical-strike');
  assert.equal(attack.crit, 0.2);
  assert.equal(spell.crit, 0.2);
  assert.equal(spell.more.spell, 0.9);
  assert.equal(pobSupportCostInfo(5, attack).manaCost, 6);
  assert.equal(pobSupportCostInfo(20, spell).manaCost, 24);
  const state = {};
  const hit = {type: 'hit', now: 0, attack: true};
  assert.deepEqual(advancePobSupportEvent(attack, {}, hit).linked, []);
  assert.deepEqual(advancePobSupportEvent(attack, {}, {...hit, critical: true}).linked, ['fireball-instance']);
  const fire = now => advancePobSupportEvent(spell, state, {type: 'linkedTrigger', now}).triggered;
  assert.deepEqual([fire(0), fire(149), fire(150)], [true, false, true]);
});

test('Cast on Melee Kill requires an actual attack kill and boosts only the triggered spell', () => {
  const [attack, spell] = pair('heavy', 'fireball', 'cast-on-melee-kill');
  const kill = {type: 'kill', now: 100, attack: true};
  assert.deepEqual(advancePobSupportEvent(attack, {}, kill).linked, []);
  assert.deepEqual(advancePobSupportEvent(attack, {}, {...kill, melee: true}).linked, ['fireball-instance']);
  assert.ok(Math.abs(spell.more.spell - 1.39) < 1e-9);
  assert.equal(spell.increased.spell, 0.1);
  assert.equal(attack.more, undefined);
});

test('Hextouch triggers a free hex; 3.19 reduced duration, quality curse effect', () => {
  const [hit, curse] = pair('fireball', 'mechanic-curse-frailty', 'hextouch');
  assert.deepEqual(advancePobSupportEvent(hit, {}, {type: 'hit', now: 0}).linked, ['mechanic-curse-frailty-instance']);
  assert.equal(pobSupportCostInfo(10, hit).manaCost, 13);
  assert.equal(pobSupportCostInfo(10, curse).manaCost, 0);
  const aura = pobSupportAura(curse, {curse: true, durationMs: 10000});
  // 3.19: no less-effect penalty; 20 quality = +10% increased curse
  // effect, level 20 = 12% reduced curse duration.
  assert.ok(Math.abs(aura.curseEffect - 1.1) < 1e-9);
  assert.equal(aura.durationMs, 8800);
});

test('Cast while Channelling preserves remainder and triggered spell penalty through JSON state', () => {
  const [channel, spell] = pair('cyclone', 'fireball', 'cast-while-channelling');
  const state = {};
  assert.equal(spell.damage, 0.7); // 3.19 CwC: triggered spells 30% less
  assert.equal(spell.nonDamagingAilmentEffect, 0.1); // 3.19 CwC quality
  assert.deepEqual(advancePobSupportEvent(channel, state, {type: 'channel', now: 310, elapsedMs: 310}).linked, []);
  const restored = JSON.parse(JSON.stringify(state));
  const tick = {type: 'channel', now: 960, elapsedMs: 650};
  assert.deepEqual(advancePobSupportEvent(channel, restored, tick).linked, Array(2).fill('fireball-instance')); // 3.19 CwC interval 350ms: 960ms total = 2 triggers
  advancePobSupportEvent(channel, state, tick);
  assert.deepEqual(restored, state);
});

test('Guardian’s Blessing requires a living guardian and drains its life and ES pool at the second effect rate', () => {
  const [aura, guardian] = pair('pob-haste', 'summon-zombie', 'guardians-blessing', 1);
  assert.equal(pobSupportAura(aura, {guardianAlive: false}).selfEffect, 0);
  assert.equal(pobSupportAura(aura, {guardianAlive: true}).selfEffect, 0.75);
  assert.equal(pobSupportReservation({manaReservationPercent: 50}, aura).manaPercent, 0);
  assert.equal(pobSupportMinion(guardian, {limit: 1, maxLife: 800, maxEnergyShield: 200}).guardianPhysicalDps, 80);
  assert.equal(pobSupportCostInfo(20, guardian).manaCost, 40);
});

test('weapon-restricted supports reject an incompatible equipped family', () => {
  for (const row of current) {
    const allowed = row.effectId === 'SupportFissure' ? POB_SUPPORT_WEAPONS.SupportTrauma : POB_SUPPORT_WEAPONS[row.effectId];
    if (!allowed) continue;
    const definition = GEM_LEVEL_DATA[row.id];
    const skill = POB_ACTIVE_GEMS.find(gem => gem.phaseStatus === 'in-scope'
      && pobSupportEligible(definition, gem.skillTypes, {weaponTypes: allowed}));
    assert.ok(skill, row.name);
    const types = skill.skillTypes;
    const invalid = allowed.includes('Bow') ? 'One Handed Sword' : 'Bow';
    assert.equal(pobSupportEligible(definition, types, {weaponTypes: allowed, weaponType: allowed[0]}), true, row.name);
    assert.equal(pobSupportEligible(definition, types, {weaponTypes: allowed, weaponType: invalid}), false, row.name);
  }
});

test('one shared support computes independent active costs and instance state across JSON reload', () => {
  const fireball = {instanceId: 'first', definitionId: 'fireball', level: 1, quality: 10,
    supportState: {inspirationCharges: 2}, context: {mana: 100}};
  const second = {...fireball, instanceId: 'second', level: 10, context: {mana: 0}, supportState: {}};
  const candidates = [
    {definitionId: 'pob-support-inspiration', instanceId: 'shared', quality: 20},
    {definitionId: 'pob-support-empower', instanceId: 'level', grant: {level: 3}},
    {definitionId: 'pob-support-enhance', instanceId: 'quality', effectiveLevel: 3},
  ];
  const actives = [fireball, second];
  const snapshot = JSON.stringify(actives);
  const [left, right] = resolvePobSupportLoadout(actives, candidates);
  assert.equal(left.cost.canPay, true);
  assert.equal(right.cost.canPay, false);
  assert.equal(left.level, 3);
  assert.equal(right.level, 12);
  assert.equal(left.quality, 26);
  assert.equal(left.bonuses.more.elemental, 1.06);
  assert.equal(right.bonuses.more?.elemental, undefined);
  assert.ok(left.cost.manaCost < right.cost.manaCost);
  assert.equal(left.links[0].candidate, right.links[0].candidate);
  assert.deepEqual(resolvePobSupportLoadout(JSON.parse(snapshot), candidates), [left, right]);
  assert.equal(JSON.stringify(actives), snapshot);
});

test('loadout requirement suspension uses trained level and restores the link when attributes recover', () => {
  const active = [{definitionId: 'fireball', instanceId: 'spell'}];
  const candidate = [{definitionId: 'faster-casting', instanceId: 'speed', level: 1, effectiveLevel: 3}];
  const context = {playerLevel: 100, attributes: {strength: 0, dexterity: 0, intelligence: 0}};
  const [paused] = resolvePobSupportLoadout(active, candidate, context);
  assert.equal(paused.links.length, 0);
  assert.ok(paused.rejected[0].reason.includes('智慧'));
  context.attributes.intelligence = pobSupportRuntimeEffect('faster-casting', 1).requirements.intelligence;
  const [ready] = resolvePobSupportLoadout(active, candidate, context);
  assert.equal(ready.links.length, 1);
  assert.equal(ready.bonuses.sourceEffects[0].level, 3);
});
