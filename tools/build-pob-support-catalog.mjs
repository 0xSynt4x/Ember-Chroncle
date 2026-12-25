import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {classifyGemScope} from '../src/skills/gem-scope.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const sourceRoot = resolve(root, 'PathOfBuilding-dev/src/Data');
const baseline = JSON.parse(await readFile(resolve(root, 'work/skill-gem-coverage-baseline.json'), 'utf8'));
const sourceRows = baseline.rows.filter(row => row.category === 'support' || row.category === 'support-hybrid');
const outputPath = resolve(root, 'src/data/pob-support-gem-catalog.mjs');
const checkOnly = process.argv.includes('--check');

assert.equal(sourceRows.length, 263, 'Expected all 263 PoB support source rows');
const sourceTexts = new Map();
for (const [relativePath, expectedHash] of Object.entries(baseline.sourceFilesSha256)) {
  const normalizedPath = relativePath.replace(/^PathOfBuilding-dev\/src\/Data\//, '').replaceAll('\\', '/');
  const sourceText = (await readFile(resolve(sourceRoot, normalizedPath), 'utf8')).replaceAll('\r\n', '\n');
  const actualHash = createHash('sha256').update(sourceText).digest('hex');
  assert.equal(actualHash, expectedHash, 'Locked PoB source changed: ' + relativePath);
  sourceTexts.set(normalizedPath, sourceText);
}

const gemDefinitions = parseGemDefinitions(sourceTexts.get('Gems.lua'));
const rows = sourceRows.map(sourceRow => {
  const definition = gemDefinitions.get(sourceRow.metadataId);
  assert.ok(definition, 'Missing locked PoB gem metadata ' + sourceRow.metadataId);
  assert.equal(definition.effectId, sourceRow.effect, 'PoB effect mismatch for ' + sourceRow.metadataId);
  assert.equal(definition.name, sourceRow.name, 'PoB name mismatch for ' + sourceRow.metadataId);

  const skillPath = sourceRow.source.startsWith('Skills/') ? sourceRow.source : 'Skills/' + sourceRow.source;
  const skillText = sourceTexts.get(skillPath);
  assert.ok(skillText, 'Missing hashed support skill source ' + skillPath);
  const skillDefinition = parseSupportSkill(skillText, sourceRow.effect, skillPath);
  const sourceHasLevelTable = Boolean(skillDefinition?.levels.length);
  if (skillDefinition) assert.equal(skillDefinition.support, true, 'PoB skill is not marked as a support for ' + sourceRow.effect);

  const id = sourceRow.projectId ?? 'pob-support-' + slug(sourceRow.effect);
  const deferred = /awakened|transfigured|anomalous|divergent|phantasmal|alternate quality/i.test(sourceRow.name + ' ' + definition.tagString);
  // Availability also follows gem-scope.mjs: link supports and the
  // user-deferred Vaal supports are phase-deferred, not just awakened ones.
  // Trigger/deployment/reservation archetypes stay phase in-scope there and
  // are only completion-deferred.
  const scope = classifyGemScope({effectId: definition.effectId, name: definition.name, tags: definition.tags});
  const phaseDeferred = deferred || scope.phaseStatus === 'deferred';
  const attributes = {
    strength: definition.requirements.strength,
    dexterity: definition.requirements.dexterity,
    intelligence: definition.requirements.intelligence,
  };
  const gemColor = [
    attributes.strength > 0 ? 'red' : null,
    attributes.dexterity > 0 ? 'green' : null,
    attributes.intelligence > 0 ? 'blue' : null,
  ].filter(Boolean);

  return {
    id,
    name: definition.name,
    effectId: definition.effectId,
    metadataId: sourceRow.metadataId,
    source: sourceRow.source,
    projectSupportId: sourceRow.projectId,
    sourceFields: {
      gameId: definition.gameId,
      variantId: definition.variantId,
      secondaryEffectId: definition.secondaryEffectId,
      vaalGem: definition.vaalGem,
      tags: definition.tags,
      tagString: definition.tagString,
      requirements: attributes,
      naturalMaxLevel: definition.naturalMaxLevel,
      gemColor,
      sourceHasLevelTable,
      importedProjectLevelData: sourceRow.levelTable,
      skill: skillDefinition,
      ...(!sourceHasLevelTable ? {
        sourceMissing: {
          field: 'skill.levels',
          reason: skillDefinition
            ? 'PoB ' + skillPath + ' defines ' + sourceRow.effect + ' without a source level table.'
            : 'PoB ' + skillPath + ' has no skills["' + sourceRow.effect + '"] definition.',
        },
      } : {}),
    },
    phaseStatus: phaseDeferred ? 'deferred' : 'in-scope',
    phaseReason: deferred ? '替代或觉醒辅助宝石留待后续阶段'
      : phaseDeferred ? scope.phaseReason : null,
    nextPhase: deferred ? '替代辅助宝石阶段' : null,
    // Completion scope is separate from availability (see gem-scope.mjs):
    // trigger/deployment/reservation supports are deferred as archetypes.
    completionStatus: scope.completionStatus,
    completionReason: scope.completionReason,
    completionEligible: scope.completionEligible,
  };
});

assert.equal(new Set(rows.map(row => row.id)).size, rows.length, 'Support project IDs must be unique');
assert.equal(new Set(rows.map(row => row.metadataId)).size, rows.length, 'Support metadata IDs must be unique');
assert.equal(rows.filter(row => row.phaseStatus === 'deferred').length, 41, 'Deferred support scope changed');
assert.equal(rows.filter(row => row.completionStatus === 'in-scope').length, 193, 'Support completion scope changed');

const hashes = Object.fromEntries(Object.entries(baseline.sourceFilesSha256).map(([path, hash]) => [
  path.replace(/^PathOfBuilding-dev\/src\/Data\//, '').replaceAll('\\', '/'), hash,
]));
const output = [
  '// Generated from the locked PoB 3.29 source snapshot.',
  'export const POB_SUPPORT_GEM_SOURCE_SHA256 = ' + JSON.stringify(hashes, null, 2) + ';',
  'export const POB_SUPPORT_GEMS = [',
  ...rows.map(row => JSON.stringify(row) + ','),
  '];',
  '',
].join('\n');

if (checkOnly) {
  assert.equal(await readFile(outputPath, 'utf8'), output, 'Support gem catalog is stale');
} else {
  await writeFile(outputPath, output);
}
console.log('PoB support catalog ' + (checkOnly ? 'current' : 'written') + ': ' + rows.length + ' rows, ' + rows.filter(row => row.phaseStatus === 'deferred').length + ' deferred');

function parseGemDefinitions(source) {
  const result = new Map();
  const definitionPattern = /^\t\["([^"]+)"\] = \{([\s\S]*?)\n\t\},/gm;
  for (const match of source.matchAll(definitionPattern)) {
    const [, metadataId, body] = match;
    const value = name => body.match(new RegExp('\\b' + name + '\\s*=\\s*"([^"]*)"'))?.[1] ?? null;
    const numeric = name => {
      const found = body.match(new RegExp('\\b' + name + '\\s*=\\s*(\\d+)'));
      assert.ok(found, 'Missing PoB ' + name + ' in ' + metadataId);
      return Number(found[1]);
    };
    const tagsBody = body.match(/\btags\s*=\s*\{([^}]+)\}/)?.[1] ?? '';
    const tags = [...tagsBody.matchAll(/\b(\w+)\s*=\s*true/g)].map(tag => tag[1]);
    const definition = {
      name: value('name'),
      gameId: value('gameId'),
      variantId: value('variantId'),
      effectId: value('grantedEffectId'),
      secondaryEffectId: value('secondaryGrantedEffectId'),
      vaalGem: /\bvaalGem\s*=\s*true\b/.test(body),
      tags,
      tagString: value('tagString'),
      requirements: {strength: numeric('reqStr'), dexterity: numeric('reqDex'), intelligence: numeric('reqInt')},
      naturalMaxLevel: numeric('naturalMaxLevel'),
    };
    assert.ok(definition.name && definition.effectId, 'Incomplete PoB gem definition ' + metadataId);
    assert.ok(!result.has(metadataId), 'Duplicate PoB metadata ID ' + metadataId);
    result.set(metadataId, definition);
  }
  return result;
}

function parseSupportSkill(source, effectId, sourcePath) {
  const body = source.match(new RegExp('^skills\\["' + effectId + '"\\] = \\{([\\s\\S]*?)\\n\\}', 'm'))?.[1];
  if (!body) return null;

  const readSection = name => body.match(new RegExp('\\b' + name + '\\s*=\\s*\\{([\\s\\S]*?)\\n\\t\\},'))?.[1] ?? null;
  const readList = name => {
    const section = readSection(name);
    return section ? [...section.matchAll(/"([^"]+)"/g)].map(match => match[1]) : [];
  };
  const readNumbers = name => {
    const found = body.match(new RegExp('\\b' + name + '\\s*=\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+))'));
    return found ? Number(found[1]) : null;
  };
  const levelsSection = readSection('levels');
  const stats = readList('stats');
  const levelRows = levelsSection ? [...levelsSection.matchAll(/^\t\t\[(\d+)\] = \{ (.*) \},$/gm)].map(([, level, raw]) => {
    const valuesText = raw.split(/\s+[A-Za-z_]\w*\s*=/, 1)[0].replace(/,\s*$/, '');
    const values = valuesText ? valuesText.split(/,\s*/).map(Number) : [];
    const costsBody = raw.match(/\bcost\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
    const interpolationBody = raw.match(/\bstatInterpolation\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
    return {
      level: Number(level),
      values,
      statValues: Object.fromEntries(stats.slice(0, values.length).map((stat, index) => [stat, values[index]])),
      costs: Object.fromEntries([...costsBody.matchAll(/\b([A-Za-z_]\w*)\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)].map(([, key, value]) => [key, Number(value)])),
      statInterpolation: [...interpolationBody.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(match => Number(match[0])),
      fields: Object.fromEntries([...raw.matchAll(/\b([A-Za-z_]\w*)\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)].map(([, key, value]) => [key, Number(value)])),
      source: raw,
    };
  }) : [];
  if (levelRows.length) {
    assert.deepEqual(levelRows.map(row => row.level), levelRows.map((_, index) => index + 1), 'Non-contiguous support levels for ' + effectId);
  }

  return {
    source: sourcePath,
    name: body.match(/\bname\s*=\s*"([^"]+)"/)?.[1] ?? null,
    description: body.match(/\bdescription\s*=\s*"([^"]+)"/)?.[1] ?? null,
    support: /\bsupport\s*=\s*true\b/.test(body),
    requiredSkillTypes: [...(body.match(/\brequireSkillTypes\s*=\s*\{([^}]+)\}/)?.[1] ?? '').matchAll(/SkillType\.(\w+)/g)].map(match => match[1]),
    addedSkillTypes: [...(body.match(/\baddSkillTypes\s*=\s*\{([^}]+)\}/)?.[1] ?? '').matchAll(/SkillType\.(\w+)/g)].map(match => match[1]),
    excludedSkillTypes: [...(body.match(/\bexcludeSkillTypes\s*=\s*\{([^}]+)\}/)?.[1] ?? '').matchAll(/SkillType\.(\w+)/g)].map(match => match[1]),
    statDescriptionScope: body.match(/\bstatDescriptionScope\s*=\s*"([^"]+)"/)?.[1] ?? null,
    stats,
    qualityStats: readSourceStatTable(readSection('qualityStats'), sourcePath, effectId, 'qualityStats'),
    constantStats: readSourceStatTable(readSection('constantStats'), sourcePath, effectId, 'constantStats'),
    constantFlags: readList('constantFlags'),
    baseEffectiveness: readNumbers('baseEffectiveness'),
    incrementalEffectiveness: readNumbers('incrementalEffectiveness'),
    levels: levelRows,
    ...(levelRows.length ? {} : {sourceMissing: {field: 'levels', reason: 'PoB ' + sourcePath + ' has no source level rows for ' + effectId + '.'}}),
  };
}

function readSourceStatTable(source, sourcePath, effectId, field) {
  if (source === null) return {status: 'notApplicable', reason: 'PoB ' + sourcePath + ' defines no ' + field + ' block for ' + effectId + '.'};
  const rows = [...source.matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)]
    .map(([, stat, value]) => ({stat, value: Number(value)}));
  const namedValues = [...source.matchAll(/\["([^"]+)"\]\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)]
    .map(([, stat, value]) => ({stat, value: Number(value)}));
  return {status: 'sourcePresent', rows: [...rows, ...namedValues], source};
}

function slug(value) {
  return value.replace(/^Support/i, '').replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
