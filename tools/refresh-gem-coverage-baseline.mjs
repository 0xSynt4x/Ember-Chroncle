import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {POB_ACTIVE_GEMS} from '../src/data/pob-active-gem-catalog.mjs';
import {POB_SUPPORT_GEMS} from '../src/data/pob-support-gem-catalog.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const sourceRoot = path.join(root, 'PathOfBuilding-dev', 'src', 'Data');
const baselinePath = path.join(root, 'work', 'skill-gem-coverage-baseline.json');
const checkOnly = process.argv.includes('--check');
const baseline = JSON.parse(await readFile(baselinePath, 'utf8'));
const sourceTexts = new Map();

for (const [sourcePath, expectedHash] of Object.entries(baseline.sourceFilesSha256)) {
  const normalizedPath = sourcePath.replaceAll('\\', '/');
  const resolvedPath = path.join(sourceRoot, ...normalizedPath.split('/'));
  const sourceText = (await readFile(resolvedPath, 'utf8')).replaceAll('\r\n', '\n');
  const actualHash = createHash('sha256').update(sourceText).digest('hex');
  assert.equal(actualHash, expectedHash, 'Locked PoB source changed: ' + sourcePath);
  sourceTexts.set(normalizedPath, sourceText);
}

const activeByEffect = new Map(POB_ACTIVE_GEMS.map(gem => [gem.effectId, gem]));
const supportByMetadataId = new Map(POB_SUPPORT_GEMS.map(gem => [gem.metadataId, gem]));
let sourceLevelTableEntries = 0;
let projectLevelTableEntries = 0;

for (const row of baseline.rows) {
  assert.match(row.effect, /^\w+$/, 'Unexpected PoB effect ID ' + row.effect);
  const normalizedSource = row.source.replaceAll('\\', '/');
  const sourcePath = normalizedSource.startsWith('Skills/')
    ? normalizedSource
    : path.posix.join('Skills', normalizedSource);
  const sourceText = sourceTexts.get(sourcePath);
  assert.ok(sourceText, 'Missing locked skill source ' + sourcePath);
  const definitionStart = sourceText.indexOf('skills["' + row.effect + '"] = {');
  assert.ok(definitionStart >= 0, 'Missing source skill definition ' + row.effect + ' in ' + sourcePath);
  const nextDefinition = sourceText.indexOf('skills["', definitionStart + 1);
  const definition = sourceText.slice(definitionStart, nextDefinition < 0 ? sourceText.length : nextDefinition);
  const sourceLevelCount = [...definition.matchAll(/^\t\t\[\d+\] = \{ .*?\blevelRequirement = \d+,/gm)].length;

  const activeGem = activeByEffect.get(row.effect);
  const supportGem = supportByMetadataId.get(row.metadataId);
  const projectId = row.projectId ?? supportGem?.id ?? activeGem?.id;
  const projectLevelData = projectId ? GEM_LEVEL_DATA[projectId] : null;
  assert.ok(sourceLevelCount > 0, 'Missing source level rows for ' + row.effect + ' in ' + sourcePath);
  assert.ok(projectLevelData?.levelRows?.length, 'Missing imported project level rows for ' + row.effect + ' / ' + projectId);
  assert.equal(projectLevelData.levelRows.length, sourceLevelCount, 'Source and imported level counts differ for ' + row.effect);

  row.sourceLevelTable = {status: 'sourcePresent', levelCount: sourceLevelCount};
  row.levelTable = true;
  sourceLevelTableEntries++;
  projectLevelTableEntries++;
}

baseline.counts.sourceLevelTableEntries = sourceLevelTableEntries;
baseline.counts.levelTableEntries = projectLevelTableEntries;
baseline.counts.projectLevelTableEntries = projectLevelTableEntries;
const generated = JSON.stringify(baseline, null, 2) + '\n';
if (checkOnly) {
  assert.equal(await readFile(baselinePath, 'utf8'), generated, 'Gem coverage baseline is stale. Run node tools/refresh-gem-coverage-baseline.mjs.');
} else {
  await writeFile(baselinePath, generated);
}
console.log('Gem coverage baseline ' + (checkOnly ? 'current' : 'updated') + ': ' + sourceLevelTableEntries + ' source and project level tables.');

