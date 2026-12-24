import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { POB_ACTIVE_ADAPTERS } from '../src/skills/pob-active-adapters.mjs';
import { SKILLS } from '../src/skills/skill-data.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const auditPath = resolve(root, 'work/pob-active-runtime-audit.json');
const sourcePath = resolve(root, 'src/skills/skill-data.mjs');
const checkOnly = process.argv.includes('--check');
const audit = JSON.parse(readFileSync(auditPath, 'utf8'));
const sourceLines = readFileSync(sourcePath, 'utf8').split(/\r?\n/);
const runtimeFactoryLine = sourceLines.findIndex(line => line.includes('const POB_DIRECT_SKILLS=')) + 1;
if (runtimeFactoryLine < 1) throw new Error('Could not locate the PoB active skill runtime factory.');
const refreshed = structuredClone(audit);
const rowById = new Map(refreshed.rows.map(row => [row.id, row]));

for (const [id, adapter] of Object.entries(POB_ACTIVE_ADAPTERS)) {
  const row = rowById.get(id);
  const skill = SKILLS.find(candidate => candidate.id === id);
  if (!row || !skill) throw new Error(`Missing catalog audit or live skill entry for ${id}.`);
  row.currentRuntimeMapping = {
    skill: { id, name: skill.name, path: 'src/skills/skill-data.mjs', line: runtimeFactoryLine, effects: skill.effects },
    minionData: null,
    executionPath: [
      'src/core/systems.mjs#nativeSkillDamage',
      'src/core/engine.mjs#calculateStats',
      'src/core/engine.mjs#attackEnemy',
      'src/combat/conversion.mjs#convertHit',
      ...(adapter.mechanics.ailment ? ['src/core/engine.mjs#nativeDotRate', 'src/core/engine.mjs#addAilment'] : []),
    ],
  };
  row.singleTargetAdaptationClass = adapter.mechanics.ailment ? 'ailment/DoT' : 'direct hit';
  row.exactMissingBehavior = [
    `Mapped to the live PoB adapter ${id}; level-specific hit endpoints and damage effectiveness feed nativeSkillDamage at the gem's required level.`,
    adapter.mechanics.ailment ? 'The imported per-minute DoT stat is scaled and reaches the native ailment ticker.' : '',
    `Supported: ${adapter.supportedSourceEffects.join(' ')}`,
    `Still unsupported in the single-target model: ${adapter.unsupportedMechanics.join(' ')}`,
  ].filter(Boolean).join(' ');
}

const mappedSkills = refreshed.rows.filter(row => row.currentRuntimeMapping?.skill).length;
const mappedMinions = refreshed.rows.filter(row => row.currentRuntimeMapping?.minionData).length;
const mappedBoth = refreshed.rows.filter(row => row.currentRuntimeMapping?.skill && row.currentRuntimeMapping?.minionData).length;
const mappedAny = refreshed.rows.filter(row => row.currentRuntimeMapping?.skill || row.currentRuntimeMapping?.minionData).length;
refreshed.validation.mappingCounts = {
  skills: mappedSkills, minionData: mappedMinions, both: mappedBoth, any: mappedAny,
  none: refreshed.rows.length - mappedAny,
  gemLevelOnly: refreshed.rows.filter(row => !row.currentRuntimeMapping?.skill && !row.currentRuntimeMapping?.minionData && row.gemLevelDataMapping).length,
};

if (checkOnly) {
  if (JSON.stringify(audit) !== JSON.stringify(refreshed)) {
    throw new Error('Active runtime audit is stale. Run node tools/refresh-pob-active-runtime-audit.mjs.');
  }
  console.log(`Active runtime audit is current: ${refreshed.rows.length} rows, ${mappedAny} executable mappings.`);
} else {
  writeFileSync(auditPath, `${JSON.stringify(refreshed, null, 2)}\n`);
  console.log(`Refreshed active runtime audit: ${refreshed.rows.length} rows, ${mappedAny} executable mappings.`);
}
