// node tools/import-pob-active-gem-catalog.mjs [--check]
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { POB_ACTIVE_GEMS as previousCatalog } from '../src/data/pob-active-gem-catalog.mjs';
import { classifyGemScope, COMPLETION_STATUSES, USER_DEFERRED_EFFECTS } from '../src/skills/gem-scope.mjs';

const projectRoot = new URL('../', import.meta.url);
const sourceDataDirectory = new URL('PathOfBuilding-dev/src/Data/', projectRoot);
const gemsPath = new URL('Gems.lua', sourceDataDirectory);
const skillsDirectory = new URL('Skills/', sourceDataDirectory);
const catalogPath = new URL('../src/data/pob-active-gem-catalog.mjs', import.meta.url);
const definitionsPath = new URL('../src/data/pob-gem-definitions.mjs', import.meta.url);
const baselinePath = new URL('../work/skill-gem-coverage-baseline.json', import.meta.url);
const checkOnly = process.argv.includes('--check');
const unknownArguments = process.argv.slice(2).filter(argument => argument !== '--check');
assert.equal(unknownArguments.length, 0, `Unknown arguments: ${unknownArguments.join(' ')}`);

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const captureNumber = (source, field, context) => {
  const fieldPatterns = { reqStr: /\breqStr\s*=\s*(\d+)/, reqDex: /\breqDex\s*=\s*(\d+)/, reqInt: /\breqInt\s*=\s*(\d+)/, naturalMaxLevel: /\bnaturalMaxLevel\s*=\s*(\d+)/ };
  const match = source.match(fieldPatterns[field]);
  assert.ok(match, `Missing ${field} in ${context}`);
  return Number(match[1]);
};
const slugifyEffectId = effectId => effectId
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
  .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
  .replace(/[^A-Za-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .toLowerCase();
const normalizeVariantId = value => value.replace(/[^a-z0-9]/gi, '').toLowerCase();
const hasBooleanSourceField = (source, fieldNames) => fieldNames.some(fieldName =>
  new RegExp(`^\t\t${fieldName}\s*=\s*true\s*,?\s*$`, 'm').test(source));
const attributeColorByTag = { strength: 'red', dexterity: 'green', intelligence: 'blue' };

let gemBytes;
try {
  gemBytes = await readFile(gemsPath);
} catch (error) {
  if (error.code === 'ENOENT') {
    console.error('Local PoB source snapshot missing: PathOfBuilding-dev/src/Data/Gems.lua (not in repo; restore the locked snapshot to regenerate).');
    process.exit(1);
  }
  throw error;
}
const gemsSource = gemBytes.toString('utf8').replaceAll('\r\n', '\n');
const skillFileNames = (await readdir(skillsDirectory))
  .filter(fileName => fileName.endsWith('.lua'))
  .sort((left, right) => left.localeCompare(right, 'en'));
assert.ok(skillFileNames.length > 0, `No PoB Skills/*.lua files found at ${fileURLToPath(skillsDirectory)}`);
const skillFiles = await Promise.all(skillFileNames.map(async fileName => {
  const filePath = new URL(fileName, skillsDirectory);
  const bytes = await readFile(filePath);
  return {
    fileName,
    bytes,
    source: bytes.toString('utf8').replaceAll('\r\n', '\n'),
  };
}));
const sourceFileSha256 = Object.fromEntries([
  ['PathOfBuilding-dev/src/Data/Gems.lua', sha256(gemBytes)],
  ...skillFiles.map(file => [`PathOfBuilding-dev/src/Data/Skills/${file.fileName}`, sha256(file.bytes)]),
]);
const baselineSourceFileSha256 = Object.fromEntries([
  ['Gems.lua', sha256(gemBytes)],
  ...skillFiles.map(file => [`Skills/${file.fileName}`, sha256(file.bytes)]),
]);

const skillDefinitions = new Map();
for (const file of skillFiles) {
  for (const match of file.source.matchAll(/^skills\["([^"]+)"\] = \{\n([\s\S]*?)^\}/gm)) {
    const [, effectId, block] = match;
    const rawSkillTypes = block.match(/^\tskillTypes\s*=\s*\{([\s\S]*?)\}/m)?.[1] ?? '';
    const colorMatch = block.match(/^\tcolor\s*=\s*(\d+)/m);
    const colorValue = colorMatch ? Number(colorMatch[1]) : null;
    if (colorValue !== null) assert.ok([1, 2, 3, 4].includes(colorValue), `Invalid PoB gem color for ${effectId}`);
    const skillTypes = [...rawSkillTypes.matchAll(/\[SkillType\.([A-Za-z0-9_]+)\]\s*=\s*true/g)]
      .map(skillTypeMatch => skillTypeMatch[1]);
    skillDefinitions.set(effectId, { source: `Skills/${file.fileName}`, block, skillTypes, color: colorValue });
  }
}

const previousIdByEffect = new Map();
for (const gem of previousCatalog) {
  assert.ok(!previousIdByEffect.has(gem.effectId), `Multiple project IDs map to ${gem.effectId}`);
  previousIdByEffect.set(gem.effectId, gem.id);
}
const persistentTags = new Set(['herald', 'stance', 'banner']);
const activeRows = [];
const allRows = [];

for (const match of gemsSource.matchAll(/^\t\[("[^\n]+")\] = \{\n([\s\S]*?)^\t\},/gm)) {
  const metadataId = JSON.parse(match[1]);
  const block = match[2];
  const tagsBody = block.match(/^\t\ttags\s*=\s*\{([\s\S]*?)^\t\t\},/m)?.[1] ?? '';
  const tags = [...tagsBody.matchAll(/^\t\t\t([A-Za-z0-9_]+)\s*=\s*true\s*,?/gm)]
    .map(tagMatch => tagMatch[1]);
  const name = block.match(/^\t\tname\s*=\s*"([^"]*)"/m)?.[1];
  const effectId = block.match(/^\t\tgrantedEffectId\s*=\s*"([^"]+)"/m)?.[1];
  if (!effectId) continue;
  assert.ok(name, `Missing gem name for ${metadataId}`);
  const skillDefinition = skillDefinitions.get(effectId);
  assert.ok(skillDefinition, `Missing PoB skill block for ${effectId} (${metadataId})`);

  const grantsActiveSkill = tags.includes('grants_active_skill');
  const isSupport = tags.includes('support');
  const isPersistent = grantsActiveSkill && (
    skillDefinition.skillTypes.includes('HasReservation') || tags.some(tag => persistentTags.has(tag))
  );
  const roles = [
    ...(grantsActiveSkill ? ['active'] : []),
    ...(isPersistent ? ['persistent'] : []),
    ...(isSupport ? ['support'] : []),
  ];
  const category = grantsActiveSkill && isSupport
    ? 'support-hybrid'
    : isSupport
      ? 'support'
      : isPersistent
        ? 'persistent'
        : 'active';
  const variantId = block.match(/^\t\tvariantId\s*=\s*"([^"]+)"/m)?.[1] ?? null;
  const vaalGem = /^\t\tvaalGem\s*=\s*true\s*,?$/m.test(block);
  const isVaal = vaalGem || tags.includes('vaal');
  const isAwakened = tags.includes('awakened') || /\bAwakened\b/i.test(name);
  const isAlternateQuality = tags.some(tag => ['alternate_quality', 'alternateQuality', 'alternate-quality'].includes(tag))
    || /\b(?:Anomalous|Divergent|Phantasmal)\b/i.test(name)
    || hasBooleanSourceField(block, ['alternateQuality', 'isAlternateQuality', 'alternate_quality']);
  const hasDistinctVariantId = variantId !== null && normalizeVariantId(variantId) !== normalizeVariantId(effectId);
  const isOtherAlternative = hasDistinctVariantId && !isVaal
    && !/Alt[XY]$/.test(effectId);
  // Scope truth lives in src/skills/gem-scope.mjs: transfigured gems are
  // marked only by the AltX/AltY effect-id suffix, movement gems are
  // discarded, and completion scope is separate from availability.
  const scope = classifyGemScope({
    effectId, name, tags, skillTypes: skillDefinition.skillTypes,
    variantTypes: [
      ...(isVaal ? ['vaal'] : []),
      ...(isAwakened ? ['awakened'] : []),
      ...(isAlternateQuality ? ['alternate-quality'] : []),
      ...(isOtherAlternative ? ['other-alternative'] : []),
    ],
  });
  const {variantTypes, phaseStatus, phaseReason, completionStatus, completionReason, completionEligible} = scope;
  const requirements = {
    strength: captureNumber(block, 'reqStr', metadataId),
    dexterity: captureNumber(block, 'reqDex', metadataId),
    intelligence: captureNumber(block, 'reqInt', metadataId),
  };
  const naturalMaxLevel = captureNumber(block, 'naturalMaxLevel', metadataId);
  const row = {
    id: previousIdByEffect.get(effectId) ?? `pob-${slugifyEffectId(effectId)}`,
    name,
    effectId,
    metadataId,
    ...(variantId ? { variantId } : {}),
    tags,
    roles,
    variantTypes,
    phaseStatus,
    phaseReason,
    completionStatus,
    completionReason,
    completionEligible,
    skillTypes: skillDefinition.skillTypes,
    source: skillDefinition.source,
    category,
    naturalMaxLevel,
    requirements,
  };

  if (vaalGem) row.vaalGem = true;
  const secondaryEffectId = block.match(/^\t\tsecondaryGrantedEffectId\s*=\s*"([^"]+)"/m)?.[1];
  if (secondaryEffectId) row.secondaryEffectId = secondaryEffectId;

  const weaponRequirements = {};
  const weaponTypesBody = skillDefinition.block.match(/^\tweaponTypes\s*=\s*\{([\s\S]*?)^\t\},/m)?.[1];
  if (weaponTypesBody !== undefined) {
    const weaponTypes = [...weaponTypesBody.matchAll(/^\t\t\["([^"]+)"\]\s*=\s*true\s*,?/gm)]
      .map(weaponTypeMatch => weaponTypeMatch[1]);
    assert.ok(weaponTypes.length > 0, `Unparsed weaponTypes source field for ${effectId}`);
    weaponRequirements.weaponTypes = weaponTypes;
  }
  const requiredFields = [
    ['requiresBow', /^\trequiresBow\s*=\s*(true|false)\s*,?\s*$/m],
    ['requiresStaff', /^\trequiresStaff\s*=\s*(true|false)\s*,?\s*$/m],
    ['requiresShield', /^\trequiresShield\s*=\s*(true|false)\s*,?\s*$/m],
  ];
  for (const [field, pattern] of requiredFields) {
    const fieldMatch = skillDefinition.block.match(pattern);
    if (fieldMatch) weaponRequirements[field] = fieldMatch[1] === 'true';
  }
  if (Object.keys(weaponRequirements).length > 0) row.weaponRequirements = weaponRequirements;

  allRows.push(row);
  if (grantsActiveSkill) activeRows.push(row);
}

const count = predicate => allRows.filter(predicate).length;
const activePersistentCandidates = count(row => row.roles.includes('active') && !row.roles.includes('support'));
const supportCandidates = count(row => row.roles.includes('support'));
const dualMarkedRows = count(row => row.roles.includes('active') && row.roles.includes('support'));
const phaseStatusCounts = Object.fromEntries(['in-scope', 'deferred', 'user-deferred'].map(status => [
  status, count(row => row.phaseStatus === status),
]));
const completionStatusCounts = Object.fromEntries(COMPLETION_STATUSES.map(status => [
  status, count(row => row.completionStatus === status),
]));
const variantCounts = Object.fromEntries(['vaal', 'transfigured', 'alternate-quality', 'awakened', 'other-alternative'].map(type => [
  type, count(row => row.variantTypes.includes(type)),
]));
const categoryCounts = Object.fromEntries(['active', 'persistent', 'support', 'support-hybrid'].map(category => [
  category, activeRows.filter(row => row.category === category).length,
]));
assert.equal(allRows.length, 822, `Expected 822 PoB gem records, found ${allRows.length}`);
assert.equal(activeRows.length, 578, `Expected 578 grant-active gem rows, found ${activeRows.length}`);
assert.equal(activePersistentCandidates, 559, 'PoB active/persistent candidate coverage changed');
assert.equal(supportCandidates, 263, 'PoB support candidate coverage changed');
assert.equal(dualMarkedRows, 19, 'PoB active/support double-tag coverage changed');
assert.deepEqual(categoryCounts, { active: 516, persistent: 43, support: 0, 'support-hybrid': 19 }, 'PoB grant-active category coverage changed');
assert.deepEqual(phaseStatusCounts, { 'in-scope': 721, deferred: 97, 'user-deferred': 4 }, 'Phase status totals changed');
assert.deepEqual(completionStatusCounts, { 'in-scope': 490, deferred: 294, 'user-deferred': 4, discarded: 34 }, 'Completion scope totals changed');
assert.deepEqual(variantCounts, { vaal: 54, transfigured: 213, 'alternate-quality': 0, awakened: 38, 'other-alternative': 0 }, 'PoB variant classification changed');
assert.equal(new Set(allRows.map(row => row.effectId)).size, allRows.length, 'Duplicate PoB effect IDs');
assert.equal(new Set(allRows.map(row => row.metadataId)).size, allRows.length, 'Duplicate PoB metadata IDs');
assert.equal(new Set(allRows.map(row => row.id)).size, allRows.length, 'Duplicate project IDs');
for (const effectId of USER_DEFERRED_EFFECTS.keys()) {
  const row = allRows.find(candidate => candidate.effectId === effectId);
  assert.ok(row, `Missing user-deferred PoB gem ${effectId}`);
  assert.equal(row.phaseStatus, 'user-deferred', `${effectId} must be user-deferred`);
  assert.equal(row.completionEligible, false, `${effectId} must not enter the current-phase denominator`);
}

const catalogCounts = {
  activeRows: activeRows.length,
  activePersistentCandidates,
  supportCandidates,
  dualMarkedRows,
  phaseStatusCounts,
  completionStatusCounts,
  completionDenominator: completionStatusCounts['in-scope'],
  variantCounts,
};
const generatedCatalog = [
  '// Generated by tools/import-pob-active-gem-catalog.mjs from local PathOfBuilding-dev Gems.lua and Skills/*.lua.',
  'export const POB_ACTIVE_GEM_SOURCE_SHA256 = ' + JSON.stringify(sourceFileSha256, null, 2) + ';',
  '',
  'export const POB_ACTIVE_GEM_CATALOG_COUNTS = ' + JSON.stringify(catalogCounts, null, 2) + ';',
  '',
  'export const POB_ACTIVE_GEMS = ' + JSON.stringify(activeRows, null, 2) + ';',
  '',
].join('\n');

const previousBaseline = JSON.parse(await readFile(baselinePath, 'utf8'));
const previousProjectIdByEffect = new Map(previousBaseline.rows
  .filter(row => row.projectId)
  .map(row => [row.effect, row.projectId]));
const baselineRows = allRows.map(row => {
  const projectId = previousProjectIdByEffect.get(row.effectId) ?? null;
  const levelTable = Boolean(projectId && previousBaseline.rows.find(previous => previous.effect === row.effectId)?.levelTable);
  return {
    id: row.id,
    metadataId: row.metadataId,
    name: row.name,
    effect: row.effectId,
    ...(row.variantId ? { variantId: row.variantId } : {}),
    tags: row.tags,
    roles: row.roles,
    variantTypes: row.variantTypes,
    phaseStatus: row.phaseStatus,
    phaseReason: row.phaseReason,
    completionStatus: row.completionStatus,
    completionReason: row.completionReason,
    completionEligible: row.completionEligible,
    vaal: Boolean(row.vaalGem),
    category: row.category,
    source: row.source,
    skillTypes: row.skillTypes,
    projectId,
    levelTable,
    coverage: projectId ? 'configured' : 'missing',
  };
});
const definitionRows = allRows.map(row => {
  const sourceColor = skillDefinitions.get(row.effectId).color;
  const taggedColors = Object.entries(attributeColorByTag)
    .filter(([tag]) => row.tags.includes(tag))
    .map(([, color]) => color);
  const explicitColor = sourceColor === null ? null : sourceColor === 4 ? []
    : [({1:'red', 2:'green', 3:'blue'})[sourceColor]];
  const attributeColors = explicitColor ?? taggedColors;
  return {
    id: row.id,
    metadataId: row.metadataId,
    effectId: row.effectId,
    name: row.name,
    tags: row.tags,
    roles: row.roles,
    variantTypes: row.variantTypes,
    phaseStatus: row.phaseStatus,
    phaseReason: row.phaseReason,
    completionStatus: row.completionStatus,
    completionReason: row.completionReason,
    completionEligible: row.completionEligible,
    definitionCategory: row.category,
    sourceColor,
    attributeColors,
    attributeColorSourceStatus: sourceColor !== null ? 'source' : taggedColors.length ? 'tags' : 'sourceMissing',
  };
});
const uniqueCount = field => new Set(definitionRows.map(row => row[field])).size;
const definitionUniqueness = {
  rowCount: definitionRows.length,
  uniqueIdCount: uniqueCount('id'),
  uniqueMetadataIdCount: uniqueCount('metadataId'),
  uniqueEffectIdCount: uniqueCount('effectId'),
};
definitionUniqueness.allUnique = Object.values(definitionUniqueness).slice(1)
  .every(countValue => countValue === definitionUniqueness.rowCount);
assert.equal(definitionRows.length, allRows.length, 'Gem definition count must match the complete source baseline');
assert.equal(definitionUniqueness.allUnique, true, 'Gem definition identifiers must all be unique');
const definitionCounts = {
  gemRows: definitionRows.length,
  roleCounts: {
    active: count(row => row.roles.includes('active')),
    persistent: count(row => row.roles.includes('persistent')),
    support: count(row => row.roles.includes('support')),
  },
  candidateCounts: {
    activePersistent: activePersistentCandidates,
    support: supportCandidates,
    dualMarked: dualMarkedRows,
  },
  definitionCategoryCounts: Object.fromEntries(['active', 'persistent', 'support', 'support-hybrid'].map(category => [
    category, definitionRows.filter(row => row.definitionCategory === category).length,
  ])),
  phaseStatusCounts,
  completionStatusCounts,
  completionDenominator: completionStatusCounts['in-scope'],
  attributeColorCounts: {
    red: definitionRows.filter(row => row.attributeColors.includes('red')).length,
    green: definitionRows.filter(row => row.attributeColors.includes('green')).length,
    blue: definitionRows.filter(row => row.attributeColors.includes('blue')).length,
    white: definitionRows.filter(row => row.sourceColor === 4).length,
    sourceMissing: definitionRows.filter(row => row.attributeColorSourceStatus === 'sourceMissing').length,
  },
  sourceFileCount: Object.keys(sourceFileSha256).length,
};
const sourceSkillDefinitions = skillDefinitions.size;
const baselineCounts = {
  gemRows: allRows.length,
  activeGemRows: count(row => row.roles.includes('active')),
  supportTaggedRows: supportCandidates,
  bothActiveAndSupport: dualMarkedRows,
  activePersistentCandidates,
  supportCandidates,
  dualMarkedRows,
  neitherTagged: count(row => row.roles.length === 0),
  uniqueActiveEffects: count(row => row.roles.includes('active')),
  activeConfiguredEffects: baselineRows.filter(row => row.roles.includes('active') && row.projectId).length,
  activeMissingConfigured: baselineRows.filter(row => row.roles.includes('active') && !row.projectId).length,
  sourceSkillDefinitions,
  reservedOrPersistentActiveRows: count(row => row.roles.includes('persistent')),
  hasReservation: count(row => row.roles.includes('persistent') && skillDefinitions.get(row.effectId).skillTypes.includes('HasReservation')),
  herald: count(row => row.roles.includes('persistent') && row.tags.includes('herald')),
  stance: count(row => row.roles.includes('persistent') && row.tags.includes('stance')),
  banner: count(row => row.roles.includes('persistent') && row.tags.includes('banner')),
  levelTableEntries: previousBaseline.counts.levelTableEntries,
  currentSkills: previousBaseline.counts.currentSkills,
  currentSupports: previousBaseline.counts.currentSupports,
  minionCatalog: previousBaseline.counts.minionCatalog,
  vaalRows: variantCounts.vaal,
  vaalGemRows: count(row => Boolean(row.vaalGem)),
  transfiguredRows: variantCounts.transfigured,
  alternateQualityRows: variantCounts['alternate-quality'],
  awakenedRows: variantCounts.awakened,
  otherAlternativeRows: variantCounts['other-alternative'],
  inScopeRows: completionStatusCounts['in-scope'],
  deferredRows: completionStatusCounts.deferred,
  userDeferredRows: completionStatusCounts['user-deferred'],
  discardedRows: completionStatusCounts.discarded,
  currentPhaseCompletionDenominator: completionStatusCounts['in-scope'],
};
const generatedBaseline = JSON.stringify({
  schemaVersion: 2,
  source: 'PathOfBuilding-dev/src/Data/Gems.lua and Skills/*.lua',
  sourceCommit: null,
  counts: baselineCounts,
  phaseStatusCounts,
  completionStatusCounts,
  variantCounts,
  rows: baselineRows,
  sourceFilesSha256: baselineSourceFileSha256,
}, null, 2) + '\n';
const generatedDefinitions = [
  '// Generated by tools/import-pob-active-gem-catalog.mjs from local PathOfBuilding-dev Gems.lua and Skills/*.lua.',
  'export const POB_GEM_DEFINITION_SOURCE_SHA256 = ' + JSON.stringify(sourceFileSha256, null, 2) + ';',
  '',
  'export const POB_GEM_DEFINITION_UNIQUENESS = ' + JSON.stringify(definitionUniqueness, null, 2) + ';',
  '',
  'export const POB_GEM_DEFINITION_COUNTS = ' + JSON.stringify(definitionCounts, null, 2) + ';',
  '',
  'export const POB_GEM_DEFINITIONS = ' + JSON.stringify(definitionRows, null, 2) + ';',
  '',
].join('\n');

if (checkOnly) {
  const [currentCatalog, currentDefinitions, currentBaseline] = await Promise.all([
    readFile(catalogPath, 'utf8').catch(() => ''),
    readFile(definitionsPath, 'utf8').catch(() => ''),
    readFile(baselinePath, 'utf8').catch(() => ''),
  ]);
  const normalizeLineEndings = content => content.replace(/\r\n/g, '\n');
  const staleOutputs = [
    ...(normalizeLineEndings(currentCatalog) === generatedCatalog ? [] : ['src/data/pob-active-gem-catalog.mjs']),
    ...(normalizeLineEndings(currentDefinitions) === generatedDefinitions ? [] : ['src/data/pob-gem-definitions.mjs']),
    ...(normalizeLineEndings(currentBaseline) === generatedBaseline ? [] : ['work/skill-gem-coverage-baseline.json']),
  ];
  if (staleOutputs.length > 0) {
    console.error(`${staleOutputs.join(' and ')} ${staleOutputs.length === 1 ? 'is' : 'are'} stale; run node tools/import-pob-active-gem-catalog.mjs`);
    process.exitCode = 1;
  } else {
    console.log(`PoB gem outputs are current: ${allRows.length} source rows, ${activeRows.length} rows in active catalog, ${definitionRows.length} definitions, ${catalogCounts.completionDenominator} current-phase rows.`);
  }
} else {
  await Promise.all([
    writeFile(catalogPath, generatedCatalog, 'utf8'),
    writeFile(definitionsPath, generatedDefinitions, 'utf8'),
    writeFile(baselinePath, generatedBaseline, 'utf8'),
  ]);
  console.log(`Imported ${allRows.length} PoB source rows, ${activeRows.length} active catalog rows, and ${definitionRows.length} definitions.`);
}
