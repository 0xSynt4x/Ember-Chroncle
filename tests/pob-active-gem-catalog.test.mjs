import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { GEM_LEVEL_DATA } from '../src/data/gem-level-data.mjs';
import { POB_ACTIVE_GEMS, POB_ACTIVE_GEM_SOURCE_SHA256 } from '../src/data/pob-active-gem-catalog.mjs';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));
const slugifyEffectId = effectId => effectId
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
  .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
  .replace(/[^A-Za-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase();
const byName = name => {
  const gem = POB_ACTIVE_GEMS.find(row => row.name === name);
  assert.ok(gem, `Expected PoB active gem ${name}`);
  return gem;
};

test('includes every current PoB grant-active gem row with the expected category totals', () => {
  assert.equal(POB_ACTIVE_GEMS.length, 578);
  assert.deepEqual(
    Object.fromEntries(['active', 'persistent', 'support-hybrid'].map(category => [
      category, POB_ACTIVE_GEMS.filter(row => row.category === category).length,
    ])),
    { active: 516, persistent: 43, 'support-hybrid': 19 },
  );
});

test('preserves gem metadata, source tags, skill types, attribute requirements, and unique IDs', () => {
  assert.equal(new Set(POB_ACTIVE_GEMS.map(row => row.id)).size, POB_ACTIVE_GEMS.length);
  assert.equal(new Set(POB_ACTIVE_GEMS.map(row => row.effectId)).size, POB_ACTIVE_GEMS.length);
  assert.equal(new Set(POB_ACTIVE_GEMS.map(row => row.metadataId)).size, POB_ACTIVE_GEMS.length);

  for (const row of POB_ACTIVE_GEMS) {
    assert.equal(typeof row.id, 'string');
    assert.equal(typeof row.name, 'string');
    assert.equal(typeof row.effectId, 'string');
    assert.match(row.metadataId, /^Metadata\/Items\/Gems\/SkillGem/);
    assert.ok(row.tags.includes('grants_active_skill'), `${row.effectId} lost its source grant tag`);
    assert.ok(Array.isArray(row.skillTypes), `${row.effectId} has no skillTypes array`);
    assert.match(row.source, /^Skills\/[^/]+\.lua$/);
    assert.ok(Number.isInteger(row.naturalMaxLevel) && row.naturalMaxLevel > 0);
    assert.deepEqual(Object.keys(row.requirements).sort(), ['dexterity', 'intelligence', 'strength']);
    for (const value of Object.values(row.requirements)) assert.ok(Number.isInteger(value) && value >= 0);

    if (row.category === 'support-hybrid') assert.ok(row.tags.includes('support'));
    if (row.category === 'persistent') {
      assert.ok(row.skillTypes.includes('HasReservation') || ['herald', 'stance', 'banner'].some(tag => row.tags.includes(tag)));
    }
  }
});

test('reuses mapped project IDs and applies the PoB effect slug to unmapped variants', () => {
  const existingProjectIds = POB_ACTIVE_GEMS.filter(row => !row.id.startsWith('pob-'));
  assert.equal(existingProjectIds.length, 82);
  for (const row of POB_ACTIVE_GEMS) {
    if (row.id.startsWith('pob-')) assert.equal(row.id, `pob-${slugifyEffectId(row.effectId)}`);
  }

  assert.equal(byName('Fireball').id, 'fireball');
  assert.equal(byName('Vaal Fireball').id, 'pob-vaal-fireball');
  assert.equal(byName('Summon Skeletons').id, 'summon');
});

test('retains Vaal secondary effects and only source-backed weapon requirements', () => {
  const vaalFireball = byName('Vaal Fireball');
  assert.equal(vaalFireball.vaalGem, true);
  assert.equal(vaalFireball.secondaryEffectId, 'Fireball');

  assert.deepEqual(byName('Split Arrow').weaponRequirements, { weaponTypes: ['Bow'] });
  assert.equal(Object.hasOwn(byName('Fireball'), 'weaponRequirements'), false);
  for (const row of POB_ACTIVE_GEMS.filter(gem => gem.weaponRequirements)) {
    assert.ok(Object.keys(row.weaponRequirements).every(key => ['weaponTypes', 'requiresBow', 'requiresStaff', 'requiresShield'].includes(key)));
    if (row.weaponRequirements.weaponTypes) {
      assert.ok(row.weaponRequirements.weaponTypes.length > 0);
      assert.ok(row.weaponRequirements.weaponTypes.every(type => typeof type === 'string'));
    }
  }
});

test('records exact SHA-256 hashes for Gems.lua and every local Skills Lua source', async t => {
  assert.equal(Object.keys(POB_ACTIVE_GEM_SOURCE_SHA256).length, 11);
  assert.ok(POB_ACTIVE_GEM_SOURCE_SHA256['PathOfBuilding-dev/src/Data/Gems.lua']);
  for (const row of POB_ACTIVE_GEMS) {
    const sourcePath = `PathOfBuilding-dev/src/Data/${row.source}`;
    assert.match(POB_ACTIVE_GEM_SOURCE_SHA256[sourcePath], /^[a-f0-9]{64}$/);
  }
  // The locked PoB source snapshot is local-only (not in the repo); the
  // recorded hashes above still must be well-formed without it.
  if (Object.keys(POB_ACTIVE_GEM_SOURCE_SHA256)
    .some(relativePath => !existsSync(new URL(`../${relativePath}`, import.meta.url)))) {
    t.skip('local PoB source snapshot not present');
    return;
  }
  for (const [relativePath, expectedHash] of Object.entries(POB_ACTIVE_GEM_SOURCE_SHA256)) {
    const bytes = await readFile(new URL(`../${relativePath}`, import.meta.url));
    const actualHash = createHash('sha256').update(bytes).digest('hex');
    assert.equal(actualHash, expectedHash, `${relativePath} hash changed`);
  }
});

test('catalog generation is reproducible with --check', t => {
  if (!existsSync(new URL('../PathOfBuilding-dev/src/Data/Gems.lua', import.meta.url))) {
    t.skip('local PoB source snapshot not present');
    return;
  }
  const result = spawnSync(process.execPath, ['tools/import-pob-active-gem-catalog.mjs', '--check'], {
    cwd: projectRoot,
    encoding: 'utf8',
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /578 rows/);
});
