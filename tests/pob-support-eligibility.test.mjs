import test from 'node:test';
import assert from 'node:assert/strict';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {pobSupportEligible, resolvePobSupportCandidates, resolvePobSupportLinks, resolvePobSupportGroup} from '../src/skills/pob-support-eligibility.mjs';
import {canSupport, skillForId, SUPPORTS} from '../src/skills/skill-data.mjs';

function support(definitionId, options = {}) {
  return {
    definitionId,
    instanceId: options.instanceId ?? definitionId,
    effectiveLevel: options.effectiveLevel ?? 1,
    order: options.order ?? 0,
  };
}

test('Summon Skeletons uses its body and output types for the appropriate support checks', () => {
  const skeleton = skillForId('summon');
  const source = GEM_LEVEL_DATA.summon.sourceSkillDefinition;
  assert.ok(source.skillTypes.includes('MinionsCanExplode'));
  assert.ok(source.minionSkillTypes.includes('Attack'));
  assert.ok(!source.skillTypes.includes('Attack'));
  assert.equal(GEM_LEVEL_DATA['pob-support-prismatic-burst'].sourceSkillDefinition.ignoreMinionTypes, true);

  const increasedArea = support('pob-support-increased-area-of-effect');
  const criticalDamage = support('crit-damage');
  const prismaticBurst = support('pob-support-prismatic-burst');
  const candidates = [increasedArea, criticalDamage, prismaticBurst];
  assert.deepEqual(resolvePobSupportCandidates(source.skillTypes, candidates, source),
    [increasedArea, criticalDamage]);
  for (const {definitionId} of candidates) {
    const gem = SUPPORTS.find(entry => entry.id === definitionId);
    assert.equal(canSupport(gem, skeleton), definitionId !== prismaticBurst.definitionId, definitionId);
  }
});

test('exclusions inspect active types only and incomplete source fields fail closed', () => {
  const definition = GEM_LEVEL_DATA['pob-support-added-chaos-damage'];
  const excludedByMinionOnly = {
    ...definition,
    excludeSkillTypes: ['Attack'],
    sourceSkillDefinition: {...definition.sourceSkillDefinition},
  };
  assert.equal(pobSupportEligible(excludedByMinionOnly, ['Spell'], {minionSkillTypes: ['Attack']}), true);
  assert.equal(pobSupportEligible({...excludedByMinionOnly, addSkillTypes: undefined}, ['Spell'], {}), false);
});

test('an empty requireSkillTypes accepts an active skill with no types', () => {
  const candidate = support('pob-support-inspiration');
  assert.deepEqual(GEM_LEVEL_DATA[candidate.definitionId].requireSkillTypes, []);
  assert.deepEqual(resolvePobSupportCandidates([], [candidate]), [candidate]);
  assert.deepEqual(resolvePobSupportCandidates(['Spell'], []), []);
});

test('ordinary type entries are ORed and retain exact PoB names', () => {
  const candidate = support('pob-support-added-chaos-damage');
  assert.deepEqual(GEM_LEVEL_DATA[candidate.definitionId].requireSkillTypes, ['Damage', 'Attack']);
  for (const types of [['Damage'], ['Attack'], ['Damage', 'Attack']]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), [candidate]);
  }
  for (const types of [[], ['Spell'], ['damage', 'attack']]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), []);
  }
});

test('postfix AND requires both operands', () => {
  const candidate = support('pob-support-impending-doom');
  assert.deepEqual(GEM_LEVEL_DATA[candidate.definitionId].requireSkillTypes, ['Hex', 'AppliesCurse', 'AND']);
  assert.deepEqual(resolvePobSupportCandidates(['Hex', 'AppliesCurse'], [candidate]), [candidate]);
  for (const types of [[], ['Hex'], ['AppliesCurse']]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), []);
  }
});

test('postfix OR and AND consume only their preceding operands', () => {
  const candidate = support('pob-support-arrow-nova');
  for (const types of [
    ['Projectile', 'RangedAttack', 'ProjectilesFromUser'],
    ['ThresholdJewelProjectile', 'RangedAttack', 'ProjectilesFromUser'],
    ['Projectile', 'ThresholdJewelRangedAttack', 'ProjectilesFromUser'],
  ]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), [candidate]);
  }
  for (const types of [
    ['Projectile', 'RangedAttack'],
    ['Projectile', 'ProjectilesFromUser'],
    ['RangedAttack', 'ProjectilesFromUser'],
  ]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), []);
  }
});

test('remaining postfix stack results are ORed with compound expressions', () => {
  const candidate = support('pob-support-iron-will');
  assert.deepEqual(GEM_LEVEL_DATA[candidate.definitionId].requireSkillTypes,
    ['DegenOnlySpellDamage', 'ThresholdJewelSpellDamage', 'Spell', 'Damage', 'AND']);
  for (const types of [['DegenOnlySpellDamage'], ['ThresholdJewelSpellDamage'], ['Spell', 'Damage']]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), [candidate]);
  }
  for (const types of [[], ['Spell'], ['Damage']]) {
    assert.deepEqual(resolvePobSupportCandidates(types, [candidate]), []);
  }
});

test('postfix NOT negates the preceding operand within an exclusion expression', () => {
  const candidate = support('pob-support-multistrike');
  assert.deepEqual(GEM_LEVEL_DATA[candidate.definitionId].excludeSkillTypes,
    ['Vaal', 'NonRepeatable', 'CreatesMinion', 'NOT', 'AND']);
  assert.deepEqual(resolvePobSupportCandidates(['Multistrikeable'], [candidate]), [candidate]);
  assert.deepEqual(resolvePobSupportCandidates(['Multistrikeable', 'NonRepeatable'], [candidate]), []);
  assert.deepEqual(resolvePobSupportCandidates(['Multistrikeable', 'NonRepeatable', 'CreatesMinion'], [candidate]), [candidate]);
  assert.deepEqual(resolvePobSupportCandidates(['Multistrikeable', 'Vaal', 'CreatesMinion'], [candidate]), []);
});

test('excludeSkillTypes overrides a matching requirement and evaluates OR with NOT', () => {
  const candidate = support('pob-support-blasphemy');
  const base = ['AppliesCurse', 'Hex'];
  for (const type of ['Trapped', 'RemoteMined']) {
    assert.deepEqual(resolvePobSupportCandidates([...base, type], [candidate]), []);
    assert.deepEqual(resolvePobSupportCandidates([...base, type, 'SummonsTotem'], [candidate]), [candidate]);
  }
  const empower = support('pob-support-empower');
  assert.deepEqual(resolvePobSupportCandidates(['SkillGrantedBySupport'], [empower]), []);
});

test('addSkillTypes cascades across multiple rounds regardless of dependency order', () => {
  const duration = support('pob-support-more-duration', {order: 0});
  const feeding = support('pob-support-feeding-frenzy', {order: 1});
  const phantasm = support('pob-support-summon-phantasm', {order: 2});
  const candidates = [duration, feeding, phantasm];
  assert.deepEqual(resolvePobSupportCandidates(['Damage'], candidates), candidates);
  assert.deepEqual(resolvePobSupportCandidates(['Damage'], [phantasm, duration, feeding]), candidates);
  assert.deepEqual(resolvePobSupportCandidates(['Damage'], [duration, feeding]), []);
  assert.deepEqual(resolvePobSupportCandidates([], candidates), []);
});

test('a spell totem enables trap and multiple traps through successive type additions', () => {
  const multipleTraps = support('pob-support-multiple-traps', {order: 0});
  const trap = support('pob-support-trap', {order: 1});
  const totem = support('pob-support-spell-totem', {order: 2});
  assert.deepEqual(resolvePobSupportCandidates(['Spell', 'Totemable'], [multipleTraps, trap]), []);
  assert.deepEqual(resolvePobSupportCandidates(['Spell', 'Totemable'], [multipleTraps, trap, totem]),
    [multipleTraps, trap, totem]);
});

test('the final check removes supports excluded by later type additions', () => {
  const doom = support('pob-support-impending-doom', {order: 0});
  const blasphemy = support('pob-support-blasphemy', {order: 1});
  const types = ['AppliesCurse', 'Hex'];
  assert.deepEqual(resolvePobSupportCandidates(types, [doom]), [doom]);
  assert.deepEqual(resolvePobSupportCandidates(types, [doom, blasphemy]), [blasphemy]);
});

test('duplicate definitions keep the highest effective level and sort winners by source order', () => {
  const lower = support('pob-support-added-chaos-damage', {instanceId: 'lower', effectiveLevel: 10, order: 0});
  const higher = support('pob-support-added-chaos-damage', {instanceId: 'higher', effectiveLevel: 21, order: 2});
  const inspiration = support('pob-support-inspiration', {order: 1});
  assert.deepEqual(resolvePobSupportCandidates(['Damage'], [higher, lower, inspiration]), [inspiration, higher]);
});

test('equal-level duplicates use numeric tuple order and preserve input order for exact ties', () => {
  const later = support('pob-support-inspiration', {instanceId: 'later', order: [1, 0, 0]});
  const firstTie = support('pob-support-inspiration', {instanceId: 'first-tie', order: [0, 2, 1]});
  const secondTie = support('pob-support-inspiration', {instanceId: 'second-tie', order: [0, 2, 1]});
  const previousSocket = support('pob-support-added-chaos-damage', {order: [0, 2, 0]});
  assert.deepEqual(resolvePobSupportCandidates(['Damage'], [later, firstTie, secondTie, previousSocket]),
    [previousSocket, firstTie]);
  assert.deepEqual(resolvePobSupportCandidates([], [secondTie, firstTie]), [secondTie]);
});

test('existing runtime IDs and canonical IDs for the same source gem share duplicate selection', () => {
  const legacy = support('faster-casting', {instanceId: 'legacy', effectiveLevel: 20, order: 0});
  const canonical = support('pob-support-faster-casting', {instanceId: 'canonical', effectiveLevel: 21, order: 1});
  assert.deepEqual(resolvePobSupportCandidates(['Spell'], [legacy, canonical]), [canonical]);
});

test('resolution preserves input arrays, candidate objects, source data and Set types', () => {
  const candidate = Object.freeze(support('pob-support-lifetap', {order: Object.freeze([0, 1, 0])}));
  const candidates = Object.freeze([candidate]);
  const skillTypes = new Set(['Spell']);
  const definition = GEM_LEVEL_DATA[candidate.definitionId];
  const before = JSON.stringify(definition);
  const resolved = resolvePobSupportCandidates(skillTypes, candidates);
  assert.deepEqual(resolved, [candidate]);
  assert.equal(resolved[0], candidate);
  assert.deepEqual([...skillTypes], ['Spell']);
  assert.deepEqual(resolvePobSupportCandidates(Object.freeze(['Spell']), candidates), [candidate]);
  assert.equal(JSON.stringify(definition), before);
});

test('unknown definitions and active-only gems do not produce support candidates', () => {
  assert.deepEqual(resolvePobSupportCandidates(['Spell', 'Damage'], [
    support('missing-definition'), support('fireball'),
  ]), []);
});

test('all 263 source support definitions supply the three imported type fields', () => {
  const definitions = Object.entries(GEM_LEVEL_DATA)
    .filter(([id, row]) => row.sourceGem?.id === id && row.sourceGem.roles.includes('support'));
  assert.equal(definitions.length, 263);
  for (const [id, definition] of definitions) {
    assert.equal(definition.sourceSkillDefinition.support, true, id + ' support role');
    for (const field of ['requireSkillTypes', 'excludeSkillTypes', 'addSkillTypes']) {
      assert.ok(Array.isArray(definition[field]), id + ' ' + field);
      assert.ok(definition[field].every(type => typeof type === 'string' && type.length > 0), id + ' exact type names');
      assert.deepEqual(definition[field], definition.sourceSkillDefinition[field], id + ' source ' + field);
      assert.equal(definition.sourceFieldStatus[field].status, 'present', id + ' audited ' + field);
    }
  }
});

test('source weapon types, granted skills and Cast when Damage Taken levels gate the actual link', () => {
  const shockwave = support('pob-support-shockwave');
  const heavy = GEM_LEVEL_DATA.heavy.sourceSkillDefinition;
  assert.deepEqual(resolvePobSupportCandidates(heavy.skillTypes, [shockwave], {...heavy, weaponType: 'mace'}), [shockwave]);
  assert.deepEqual(resolvePobSupportCandidates(heavy.skillTypes, [shockwave], {...heavy, weaponType: 'sword'}), []);
  assert.deepEqual(resolvePobSupportCandidates(['Spell'], [support('pob-support-enhance')], {fromItem: true}), []);
  const grant = {...support('faster-casting'), grant: {level: 18}};
  assert.deepEqual(resolvePobSupportCandidates(['Spell'], [grant], {fromItem: true}), []);
  const cwdt = support('pob-support-cast-when-damage-taken');
  const types = ['Spell', 'Triggerable'];
  assert.deepEqual(resolvePobSupportCandidates(types, [cwdt], {levelRequirement: 38}), [cwdt]);
  assert.deepEqual(resolvePobSupportCandidates(types, [cwdt], {levelRequirement: 39}), []);
  assert.deepEqual(resolvePobSupportCandidates(types, [{...cwdt, effectiveLevel: 20}], {levelRequirement: 70}).length, 1);
});

test('higher quality wins equal levels, greater versions supersede their exact base effect', () => {
  const lower = {...support('echo'), quality: 10};
  const higher = {...support('pob-support-spell-echo'), quality: 20, order: 2};
  const greater = support('pob-support-greater-spell-echo');
  const types = GEM_LEVEL_DATA.fireball.skillTypes;
  assert.deepEqual(resolvePobSupportCandidates(types, [lower, higher]), [higher]);
  const result = resolvePobSupportLinks(types, [higher, greater, lower]);
  assert.deepEqual(result.links.map(link => link.candidate), [greater]);
  assert.deepEqual(result.rejected.map(entry => entry.reason), ['duplicate', 'superseded']);
});

test('a missing attack partner removes trigger types before qualifying Spell Echo', () => {
  const spell = {definitionId: 'fireball', instanceId: 'fire'};
  const attack = {definitionId: 'heavy', instanceId: 'attack'};
  const trigger = support('pob-support-cast-on-critical-strike');
  const echo = support('echo');
  const [alone] = resolvePobSupportGroup([spell], [trigger, echo]);
  assert.deepEqual(alone.links.map(link => link.candidate), [echo]);
  assert.ok(!alone.skillTypes.includes('Triggered'));
  const [target, source] = resolvePobSupportGroup([spell, attack], [trigger, echo]);
  assert.deepEqual(target.links.map(link => link.role), ['secondary']);
  assert.deepEqual(source.links[0].partnerIds, ['fire']);
  assert.ok(target.skillTypes.includes('Triggered'));
  assert.deepEqual(target.rejected.map(entry => entry.candidate), [echo]);
});

test('per-instance conflicts and ineligible copies do not leak across the group', () => {
  const cwdt = support('pob-support-cast-when-damage-taken');
  const stun = support('pob-support-cast-when-stunned');
  const actives = [1, 20].map(level => ({definitionId: 'fireball', instanceId: 'fire' + level, level}));
  const [low, high] = resolvePobSupportGroup(actives, [cwdt, stun]);
  assert.equal(low.links.length, 0);
  assert.deepEqual(low.rejected.map(entry => entry.reason), ['trigger-conflict', 'trigger-conflict']);
  assert.deepEqual(high.links.map(link => link.candidate), [stun]);
});
