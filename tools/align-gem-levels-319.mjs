// Align gem-level-data.mjs numeric fields to PoE 3.19.
//
// Truth source: Path of Building v2.21.1 (2022-08-20, last PoB release of
// the 3.19 league; v2.22.0 is the 3.20 release). Usage:
//   git clone --depth 1 --branch v2.21.1 \
//     https://github.com/PathOfBuildingCommunity/PathOfBuilding.git /tmp/pob-319
//   node tools/align-gem-levels-319.mjs /tmp/pob-319 [--check] [--report]
//
// Gems whose metadata did not exist in 3.19 (transfigured / 3.20+ gems,
// already sealed from acquisition) keep their current data for existing
// stock only and are listed in the report; nothing is approximated.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readdir, readFile, writeFile} from 'node:fs/promises';
import {GEM_LEVEL_DATA, GEM_LEVEL_LEGACY_EFFECTS, DAMAGE_BASE, DAMAGE_INCREMENT}
  from '../src/data/gem-level-data.mjs';
import {POB_ACTIVE_ADAPTERS} from '../src/skills/pob-active-adapters.mjs';
import {pob319Root} from './pob-319-source.mjs';
import {gem319Key} from './gem-319-identity.mjs';

const rootArgument = process.argv[2];
assert.ok(rootArgument && !rootArgument.startsWith('--'), 'Usage: node tools/align-gem-levels-319.mjs <pob-v2.21.1-dir> [--check] [--report]');
const root = pob319Root(rootArgument);
const dataDir = new URL('src/Data/', `file://${root.replace(/\/?$/, '/')}`);
const skillFiles = (await readdir(new URL('Skills/', dataDir))).filter(f => f.endsWith('.lua')).sort();
const paths = ['Gems.lua', 'Misc.lua', ...skillFiles.map(f => `Skills/${f}`)];
const texts = await Promise.all(paths.map(async p =>
  (await readFile(new URL(p, dataDir), 'utf8')).replaceAll('\r\n', '\n')));
const sourceHashes = Object.fromEntries(paths.map((p, i) => [
  `PathOfBuilding-dev/src/Data/${p}`, createHash('sha256').update(texts[i]).digest('hex'),
]));
const [gemsText, miscText, ...skillTexts] = texts.map(t => t.replaceAll('\r\n', '\n'));
const table = name => miscText.match(new RegExp(`data\\.${name} = \\{ ([^}]+)\\}`))?.[1]
  .split(',').filter(v => v.trim()).map(Number);
const monsterDamage = table('monsterDamageTable');
const monsterLife = table('monsterLifeTable');
const allyLife = table('monsterAllyLifeTable');
const monsterLife2 = table('monsterLifeTable2');
const monsterLife3 = table('monsterLifeTable3');

// --- 3.19 gem definitions (metadata -> effect / requirements) ---
const definitions = new Map();
for (const match of gemsText.matchAll(/^\t\[("[^\n]+")\] = \{\n([\s\S]*?)\n\t\},/gm)) {
  const metadataId = JSON.parse(match[1]);
  const body = match[2];
  const effect = body.match(/\bgrantedEffectId = "(\w+)"/)?.[1];
  if (!effect) continue;
  const attributes = Object.fromEntries(['Str', 'Dex', 'Int'].map(key => [
    key.toLowerCase(), Number(body.match(new RegExp('\\breq' + key + ' = (\\d+)'))?.[1] ?? 0),
  ]));
  definitions.set(metadataId, {
    metadataId, effect, attributes,
    name: body.match(/\bname = "([^"]+)"/)?.[1],
    tags: [...(body.match(/\btags = \{([^}]+)/)?.[1] || '').matchAll(/(\w+) = true/g)].map(m => m[1]),
    naturalMaxLevel: Number(body.match(/\bdefaultLevel = (\d+)/)?.[1] ?? 20),
    secondaryEffectId: body.match(/\bsecondaryGrantedEffectId = "(\w+)"/)?.[1],
  });
}

// --- 3.19 skill blocks ---
const skills = new Map();
skillTexts.forEach((text, index) => {
  for (const block of text.matchAll(/^skills\["(\w+)"\] = \{\n([\s\S]*?)\n\}/gm)) {
    if (!skills.has(block[1])) skills.set(block[1], {block: block[2], source: paths[index + 2]});
  }
});

const columns = {
  projectiles: [1], multistrike: [0, 1], 'unbound-ailments': [1, 0], 'vile-toxins': [0, 1],
  'less-duration': [0, 1], 'bleed-support': [2], 'minion-speed': [0, 1, 2], 'elemental-army': [0, 1, 2],
  'summon-phantasm': [0, 1, 2, 3], 'divine-sentinel': [0], 'feeding-frenzy': [0, 1],
  predator: [0, 1], 'meat-shield': [0, 1, 2], 'infernal-legion': [0, 1], 'fresh-meat': [0, 1],
};
const mechanicStats = {
  ElementalWeakness: ['base_resist_all_elements_%'],
  TemporalChains: ['temporal_chains_action_speed_+%_final'],
  Despair: ['base_chaos_damage_resistance_%'],
  SupportTrap: ['support_trap_damage_+%_final', 'trap_throwing_speed_+%'],
  SupportBlastchainMine: ['support_gem_mine_damage_+%_final'],
};
const flatDamage = new Set(['added-cold', 'added-lightning', 'added-chaos', 'poison-support']);
const directHitIds = new Set(Object.keys(POB_ACTIVE_ADAPTERS));
const timingKeys = ['castTime', 'attackTime', 'baseAttackTime', 'attackSpeed', 'attackSpeedMultiplier', 'cooldown', 'duration'];

function parseBlock(block) {
  const skillStats = [...block.match(/^\tstats = \{([\s\S]*?)\n\t\},/m)?.[1]?.matchAll(/"([^"]+)"/g) ?? []]
    .map(m => m[1]);
  const rows = [...block.matchAll(/^\t\t\[(\d+)\] = \{ (.*?)levelRequirement = (\d+),([^\n]*)/gm)]
    .map((match, index) => {
      assert.equal(+match[1], index + 1, 'non-contiguous level row');
      const values = match[2].split(', ').filter(v => v && !v.includes('=')).map(Number);
      const fields = match[2] + match[4];
      const costMatch = fields.match(/\bcost = \{([^}]*)\}/);
      const cost = costMatch?.[1] ?? '';
      const scalarFields = fields.replace(/\bcost = \{[^}]*\}/, '')
        .replace(/\bstatInterpolation = \{[^}]*\}/, '');
      const sourceFields = Object.fromEntries(
        [...scalarFields.matchAll(/\b([A-Za-z_]\w*) = ([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g)]
          .map(([, k, v]) => [k, Number(v)]));
      sourceFields.levelRequirement = +match[3];
      if (costMatch) sourceFields.cost = Object.fromEntries(
        [...cost.matchAll(/([A-Za-z_]\w*) = ([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/g)]
          .map(([, k, v]) => [k, Number(v)]));
      // 3.19 Vaal rows carry soulCost / skillUseStorage scalars instead of
      // the newer cost={Soul=...} / vaalStoredUses fields consumers read.
      if (sourceFields.soulCost) {
        sourceFields.cost = {...sourceFields.cost, Soul: sourceFields.soulCost};
      }
      if (sourceFields.skillUseStorage) {
        sourceFields.vaalStoredUses = sourceFields.skillUseStorage;
      }
      const interpolation = fields.match(/\bstatInterpolation = \{([^}]*)\}/)?.[1] ?? '';
      const statInterpolation = [...interpolation.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(v => Number(v[0]));
      if (/\bstatInterpolation = \{/.test(fields)) sourceFields.statInterpolation = statInterpolation;
      const num = key => Number(fields.match(new RegExp('\\b' + key + ' = ([+-]?[\\d.]+)'))?.[1] ?? 0);
      return {
        level: +match[1], values, requirement: +match[3],
        multiplier: Number(match[2].match(/baseMultiplier = ([\d.]+)/)?.[1] ?? 1),
        manaCost: Number(cost.match(/\bMana = ([\d.]+)/)?.[1] ?? 0),
        manaMultiplier: num('manaMultiplier'),
        addedDamageEffectiveness: Number(fields.match(/\bdamageEffectiveness = ([\d.]+)/)?.[1] ?? 1),
        sourceCosts: sourceFields.cost ?? {},
        sourceFields, sourceFieldPresence: {cost: !!costMatch},
        manaReservationPercent: num('manaReservationPercent'),
        lifeReservationPercent: num('lifeReservationPercent'),
        manaReservationFlat: num('manaReservationFlat'),
        lifeReservationFlat: num('lifeReservationFlat'),
        cooldown: num('cooldown'), duration: num('duration'),
        sourceTiming: Object.fromEntries(timingKeys.flatMap(key => {
          const v = fields.match(new RegExp('\\b' + key + ' = ([+-]?[\\d.]+)'))?.[1];
          return v === undefined ? [] : [[key, Number(v)]];
        })),
        soulPreventionDuration: num('soulPreventionDuration'),
        vaalStoredUses: num('vaalStoredUses') || num('skillUseStorage'),
        statValues: Object.fromEntries(skillStats.slice(0, values.length).map((s, i) => [s, values[i]])),
        statInterpolation,
      };
    });
  // 3.19 qualityStats is split Default/Alternate1..3; only Default is the
  // normal-quality effect (alternate quality is sealed from acquisition).
  const qualityBody = block.match(/\bqualityStats = \{([\s\S]*?)\n\t\},/)?.[1];
  const qualityDefault = qualityBody?.match(/\bDefault = \{([\s\S]*?)\n\t\t\},/)?.[1] ?? qualityBody;
  const pairs = body => body === undefined ? undefined : Object.fromEntries(
    [...body.matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*\}/g)]
      .map(([, k, v]) => [k, Number(v)]));
  const constantBody = block.match(/\bconstantStats = \{([\s\S]*?)\n\t\},/)?.[1];
  const firstLevelIndex = block.search(/^\t\t\[\d+\] = \{/m);
  const header = firstLevelIndex < 0 ? block : block.slice(0, firstLevelIndex);
  return {
    skillStats, rows, header,
    support: /\bsupport = true/.test(block),
    damageBase: Number(block.match(/\bbaseEffectiveness = ([\d.]+)/)?.[1]),
    growth: Number(block.match(/\bincrementalEffectiveness = ([\d.]+)/)?.[1]),
    qualityStats: pairs(qualityDefault),
    constantStats: pairs(constantBody),
    skillTypes: [...(block.match(/\bskillTypes = \{([\s\S]*?)\}/)?.[1] ?? '')
      .matchAll(/SkillType\.(\w+)\] = true/g)].map(m => m[1]),
    baseFlags: [...(block.match(/\bbaseFlags = \{([\s\S]*?)\}/)?.[1] ?? '')
      .matchAll(/(\w+)\s*=\s*true/g)].map(m => m[1]),
    topLevelTiming: Object.fromEntries(timingKeys.flatMap(key => {
      const v = header.match(new RegExp('\\b' + key + ' = ([+-]?[\\d.]+)'))?.[1];
      return v === undefined ? [] : [[key, Number(v)]];
    })),
  };
}

function sourceFieldStatus(parsed, definitionLevelStatus) {
  const {rows, header} = parsed;
  const levelFieldKeys = ['cost', 'manaMultiplier', 'manaReservationPercent', 'lifeReservationPercent',
    'manaReservationFlat', 'lifeReservationFlat', 'reservationPercent', 'cooldown', 'duration',
    'soulPreventionDuration', 'vaalStoredUses', 'storedUses', 'attackSpeedMultiplier', 'castSpeed',
    'baseMultiplier', 'damageEffectiveness', 'critChance', 'critMultiplier', 'cooldownRecovery',
    'statInterpolation'];
  const status = Object.fromEntries(levelFieldKeys.map(key => {
    const present = rows.filter(r => r.sourceFieldPresence[key] ?? Object.hasOwn(r.sourceFields, key));
    const missing = rows.filter(r => !(r.sourceFieldPresence[key] ?? Object.hasOwn(r.sourceFields, key)));
    if (!missing.length) return [key, {status: 'present'}];
    if (!present.length && new RegExp('\\b' + key + '\\s*=').test(header)) return [key, {
      status: 'notApplicable',
      reason: 'PoB stores this value at skill-definition level and supplies no per-level override.',
    }];
    return [key, {
      status: 'sourceMissing', missingLevels: missing.map(r => r.level),
      reason: 'The listed PoB level rows omit this optional source field. No numeric value is inferred.',
    }];
  }));
  const resourceNames = new Set(['Mana', 'Life', 'ES', 'Rage', 'Soul']);
  for (const row of rows) for (const name of Object.keys(row.sourceCosts)) resourceNames.add(name);
  status.costResources = Object.fromEntries([...resourceNames].sort().map(resource => {
    const presentRows = rows.filter(r => Object.hasOwn(r.sourceCosts, resource));
    const notApplicableLevels = rows.filter(r => r.sourceFieldPresence.cost
      && !Object.hasOwn(r.sourceCosts, resource)).map(r => r.level);
    const sourceMissingLevels = rows.filter(r => !r.sourceFieldPresence.cost).map(r => r.level);
    return [resource, {
      status: presentRows.length === rows.length ? 'present'
        : presentRows.length ? 'mixed' : sourceMissingLevels.length ? 'sourceMissing' : 'notApplicable',
      presentLevels: presentRows.map(r => r.level), notApplicableLevels, sourceMissingLevels,
      valuesByLevel: Object.fromEntries(presentRows.map(r => [r.level, r.sourceCosts[resource]])),
      ...(notApplicableLevels.length
        ? {notApplicableReason: 'The PoB cost table for this level does not list this resource.'} : {}),
      ...(sourceMissingLevels.length
        ? {sourceMissingReason: 'The PoB level row contains no cost table, so this resource cost is unspecified.'} : {}),
    }];
  }));
  Object.assign(status, definitionLevelStatus);
  for (const key of timingKeys) {
    const top = Object.hasOwn(parsed.topLevelTiming, key);
    const level = rows.some(r => Object.hasOwn(r.sourceTiming, key));
    status['timing.' + key] = top || level
      ? {status: 'present', location: top && level ? 'skill-definition-and-levels' : top ? 'skill-definition' : 'level-rows'}
      : {status: 'sourceMissing', reason: 'No PoB skill-definition or level-row value is present for this timing field.'};
  }
  return status;
}

// Effect ids and metadata paths were renamed after 3.19. Match a gem's
// normalized name and support role; Barrage exists in both roles.
const definitionsByKey = new Map();
for (const definition of definitions.values()) {
  const key=gem319Key(definition.name,definition.tags.includes('support'));
  assert.ok(!definitionsByKey.has(key), 'Ambiguous 3.19 gem identity: '+key);
  definitionsByKey.set(key, definition);
}
const aligned = [], kept = [], unresolved = [];
const output = {};
for (const [id, entry] of Object.entries(GEM_LEVEL_DATA)) {
  const support=entry.sourceSkillDefinition?.support??entry.sourceGem?.tags?.includes('support')??false;
  const definition = definitionsByKey.get(gem319Key(entry.sourceGem?.name,support));
  const skill = definition ? skills.get(definition.effect) : undefined;
  if (!definition || !skill || !parseBlock(skill.block).rows.length) {
    kept.push(`${id} (${entry.effect})`);
    output[id] = entry;
    continue;
  }
  const parsed = parseBlock(skill.block);
  const {skillStats} = parsed;
  // Preserve the project's imported row cap (e.g. Convocation imports
  // 10 rows); alignment replaces values, it does not extend tables.
  const rows = parsed.rows.slice(0, entry.cap || parsed.rows.length);
  const next = structuredClone(entry);
  next.source = skill.source;
  // Tag / skill-type taxonomy stays with the current catalog; only numeric
  // fields and stat names align. (3.19 PoB minionSkillTypes carry
  // ThresholdJewel* markers that would wrongly let e.g. Faster Projectiles
  // support Raise Skeletons; eligibility taxonomy is a later batch.)
  next.cap = rows.length;
  next.naturalMaxLevel = definition.naturalMaxLevel;
  next.sourceGem = {...next.sourceGem,
    requirements: definition.attributes, naturalMaxLevel: definition.naturalMaxLevel};
  next.sourceRequirements = definition.attributes;
  next.requirements = rows.map(r => r.requirement);
  if (!next.skillTypes?.length && parsed.skillTypes.length) next.skillTypes = parsed.skillTypes;

  const definitionLevelStatus = {};
  const definitionRecord = {
    source: skill.source,
    skillTypes: entry.sourceSkillDefinition?.skillTypes?.length
      ? entry.sourceSkillDefinition.skillTypes : parsed.skillTypes,
    stats: skillStats,
    baseFlags: parsed.baseFlags, support: parsed.support,
  };
  const minionSkillTypes = skill.block.match(/\bminionSkillTypes = \{([^}]*)\}/)?.[1];
  if (entry.sourceSkillDefinition?.minionSkillTypes?.length) {
    definitionRecord.minionSkillTypes = entry.sourceSkillDefinition.minionSkillTypes;
  } else if (minionSkillTypes !== undefined) {
    definitionRecord.minionSkillTypes = [...minionSkillTypes.matchAll(/SkillType\.(\w+)/g)].map(m => m[1]);
  }
  for (const key of ['cannotBeSupported', 'ignoreMinionTypes', 'unsupported']) {
    if (new RegExp('^\\t' + key + ' = true,', 'm').test(skill.block)) definitionRecord[key] = true;
  }
  if (parsed.support) {
    for (const key of ['requireSkillTypes', 'excludeSkillTypes', 'addSkillTypes']) {
      const field = skill.block.match(new RegExp('\\b' + key + '\\s*=\\s*\\{([\\s\\S]*?)\\}'));
      if (!field) {
        definitionLevelStatus[key] = {status: 'sourceMissing',
          reason: 'PoB marks this gem as a support but omits the ' + key + ' source field.'};
        delete next[key];
        continue;
      }
      definitionRecord[key] = Array.isArray(entry[key]) && entry[key].length
        ? entry[key]
        : [...field[1].matchAll(/SkillType\.(\w+)/g)].map(m => m[1]);
      definitionLevelStatus[key] = {status: 'present'};
      if (Object.hasOwn(next, key)) next[key] = definitionRecord[key];
    }
  }
  for (const [key, value] of [['qualityStats', parsed.qualityStats], ['constantStats', parsed.constantStats]]) {
    definitionRecord[key] = value === undefined
      ? {status: 'sourceMissing', reason: 'The PoB skill definition does not contain a ' + key + ' table.'}
      : {status: 'present', value};
  }
  for (const key of ['baseEffectiveness', 'incrementalEffectiveness']) {
    const raw = skill.block.match(new RegExp('\\b' + key + ' = ([+-]?[\\d.]+)'))?.[1];
    definitionRecord[key] = raw === undefined
      ? {status: 'sourceMissing', reason: 'The PoB skill definition does not contain ' + key + '.'}
      : {status: 'present', value: Number(raw)};
  }
  definitionRecord.timing = {topLevel: parsed.topLevelTiming, byLevel: rows.map(r => r.sourceTiming)};
  next.sourceSkillDefinition = definitionRecord;
  next.sourceFieldStatus = sourceFieldStatus(parsed, definitionLevelStatus);
  next.sourceLevelRows = rows.map(r => ({
    level: r.level, levelRequirement: r.requirement, values: r.values, statValues: r.statValues,
    ...(Object.hasOwn(r.sourceFields, 'statInterpolation')
      ? {statInterpolation: r.sourceFields.statInterpolation} : {}),
    sourceFields: Object.fromEntries(Object.entries(r.sourceFields).filter(([k]) => k !== 'statInterpolation')),
  }));

  const attributeRequirements = rows.map(({requirement}) => {
    const multiplier = value => {
      if (!value) return 0;
      const req = Math.round((20 + (requirement - 3) * 3) * (value / 100) ** .9
        * (parsed.support ? .5 : .7));
      return req < 14 ? 0 : req;
    };
    return {strength: multiplier(definition.attributes.str),
      dexterity: multiplier(definition.attributes.dex),
      intelligence: multiplier(definition.attributes.int)};
  });
  next.levelRows = rows.map((r, i) => ({
    level: r.level, levelRequirement: r.requirement, attributes: attributeRequirements[i],
    values: r.values, statValues: r.statValues, statInterpolation: r.statInterpolation,
    cost: r.sourceCosts, manaCost: r.manaCost, manaMultiplier: r.manaMultiplier,
    manaReservationPercent: r.manaReservationPercent, lifeReservationPercent: r.lifeReservationPercent,
    ...(r.manaReservationFlat ? {manaReservationFlat: r.manaReservationFlat} : {}),
    ...(r.lifeReservationFlat ? {lifeReservationFlat: r.lifeReservationFlat} : {}),
    cooldown: r.cooldown, duration: r.duration,
    ...(Object.keys(r.sourceTiming).length ? {sourceTiming: r.sourceTiming} : {}),
    ...(r.soulPreventionDuration ? {soulPreventionDuration: r.soulPreventionDuration} : {}),
    ...(r.vaalStoredUses != null ? {vaalStoredUses: r.vaalStoredUses} : {}),
  }));
  if (Object.hasOwn(next, 'manaCosts')) next.manaCosts = rows.map(r => r.manaCost);
  if (Object.hasOwn(next, 'manaMultipliers')) next.manaMultipliers = rows.map(r => r.manaMultiplier);
  if (Object.hasOwn(next, 'attributeRequirements')) next.attributeRequirements = attributeRequirements;
  const timingByLevel = rows.map(r => r.sourceTiming);
  if (Object.keys(parsed.topLevelTiming).length || timingByLevel.some(v => Object.keys(v).length)) {
    next.timing = {
      units: {castTime: 'seconds', attackTime: 'seconds', baseAttackTime: 'seconds',
        cooldown: 'seconds', duration: 'seconds', attackSpeedMultiplier: 'percent',
        attackSpeed: 'PoB-native'},
      variesByLevel: Object.fromEntries(timingKeys.map(k => [k, timingByLevel.some(v => Object.hasOwn(v, k))])),
      topLevel: parsed.topLevelTiming, byLevel: timingByLevel,
    };
  } else delete next.timing;
  for (const [key, pick] of [['manaReservationPercents', r => r.manaReservationPercent],
    ['lifeReservationPercents', r => r.lifeReservationPercent],
    ['manaReservationFlats', r => r.manaReservationFlat || 0],
    ['lifeReservationFlats', r => r.lifeReservationFlat || 0],
    ['cooldowns', r => r.cooldown], ['durations', r => r.duration]]) {
    if (Object.hasOwn(next, key)) next[key] = rows.map(pick);
  }
  for (const key of ['qualityStats', 'constantStats']) {
    if (!Object.hasOwn(next, key)) continue;
    if (parsed[key] === undefined) delete next[key]; else next[key] = parsed[key];
  }
  if (Object.hasOwn(next, 'addedDamageEffectiveness')) {
    next.addedDamageEffectiveness = rows.map(r => r.addedDamageEffectiveness);
  }
  const dotStats = skillStats.filter(s => /(damage_over_time|damage_to_deal_per_minute|burning_ground)/i.test(s)
    && rows.some(r => Object.hasOwn(r.statValues, s)));
  if (Object.hasOwn(next, 'damageOverTimeStats')) {
    if (dotStats.length) {
      next.damageOverTimeStats = Object.fromEntries(dotStats.map(s => [s, rows.map(r => r.statValues[s])]));
    } else { delete next.damageOverTimeStats; unresolved.push(`${id}: damageOverTimeStats 无 3.19 对应 stat`); }
  }
  const column = n => rows.map(r => r.values[n]);
  if (Object.hasOwn(next, 'values')) {
    if (mechanicStats[entry.effect]) {
      next.values = mechanicStats[entry.effect].map(stat => column(skillStats.indexOf(stat)));
    } else if (flatDamage.has(id)) {
      // flat-damage supports carry min/max instead of values; leave as-is
    } else {
      const selected = columns[id] || [0];
      if (selected.every(i => rows.every(r => Number.isFinite(r.values[i])))) {
        next.values = selected.map(column);
      } else unresolved.push(`${id}: values 列在 3.19 等级行缺失`);
    }
  }
  const minimumStat = skillStats.find(s => /^(?:spell|attack)_minimum_base_.*_damage$/.test(s));
  const maximumStat = skillStats.find(s => /^(?:spell|attack)_maximum_base_.*_damage$/.test(s));
  if (Object.hasOwn(next, 'effectiveness')) next.effectiveness = parsed.damageBase;
  if (Object.hasOwn(next, 'increment')) next.increment = parsed.growth;
  if (Object.hasOwn(next, 'min') || Object.hasOwn(next, 'max')) {
    if (flatDamage.has(id) || id === 'soul-drain') {
      next.min = column(id === 'soul-drain' ? 1 : 0);
      next.max = column(id === 'soul-drain' ? 2 : 1);
    } else if (minimumStat && maximumStat) {
      next.min = rows.map(r => r.statValues[minimumStat]);
      next.max = rows.map(r => r.statValues[maximumStat]);
    } else unresolved.push(`${id}: min/max 无 3.19 对应 stat`);
  }
  if (Object.hasOwn(next, 'dot')) {
    if (id === 'poison' || id === 'soul-drain') next.dot = column(0);
    else if (dotStats.length) next.dot = rows.map(r => r.statValues[dotStats[0]]);
    else unresolved.push(`${id}: dot 无 3.19 对应 stat`);
  }
  if (Object.hasOwn(next, 'actionData')) {
    next.actionData = {
      castTime: Number(skill.block.match(/\bcastTime = ([\d.]+)/)?.[1]),
      skillTypes: parsed.skillTypes, stats: skillStats,
      valuesByLevel: rows.map(r => r.values),
      statValuesByLevel: rows.map(r => r.statValues),
      statInterpolationByLevel: rows.map(r => r.statInterpolation),
    };
  }
  if (Object.hasOwn(next, 'power')) {
    const damageCapable = !skillStats.includes('base_deal_no_damage')
      && (parsed.skillTypes.includes('Damage') || parsed.skillTypes.includes('Attack')
        || definition.tags.includes('attack'));
    if (id === 'summon') {
      unresolved.push('summon: power 来自新版 monsterAllyDamageTable，3.19 PoB 无此表，保留现状');
    } else if (damageCapable && definition.tags.includes('attack') && !next.minionGemId) {
      next.power = rows.map(r => r.multiplier);
    } else if (directHitIds.has(id) && minimumStat && maximumStat) {
      next.power = rows.map(({requirement, statValues}) => {
        const steps = requirement - 1;
        const scale = (DAMAGE_BASE + DAMAGE_INCREMENT * steps) * parsed.damageBase
          * (1 + parsed.growth) ** steps;
        return (Math.round(scale * statValues[minimumStat])
          + Math.round(scale * statValues[maximumStat])) / 2;
      });
    } else if (damageCapable && Number.isFinite(parsed.damageBase) && parsed.damageBase > 0) {
      next.power = rows.map(({requirement, values}) => {
        const steps = requirement - 1;
        const scale = (DAMAGE_BASE + DAMAGE_INCREMENT * steps) * parsed.damageBase
          * (1 + parsed.growth) ** steps;
        if (id === 'void') return Math.round(scale * values[0]) / 60;
        return (Math.round(scale * values[0]) + Math.round(scale * values[1])) / 2;
      });
    } else unresolved.push(`${id}: power 无 3.19 重算口径，保留现状`);
  }
  if (next.minionGemId) {
    // Level-row-derived actor fields follow the 3.19 rows; actorProfiles
    // still come from minion-gem-data.mjs (newer PoB) and are listed.
    const actorLevelStat = skillStats.find(s => s === 'base_display_minion_actor_level'
      || s === 'raised_spectre_level');
    const actorLevels = rows.map(r => Number.isFinite(r.statValues[actorLevelStat])
      ? r.statValues[actorLevelStat] : r.requirement);
    const countStats = skillStats.filter(s => /number_of_.*_to_summon/.test(s));
    const limitStats = [...new Set([
      ...skillStats.filter(s => /^base_number_of_.*_allowed$/.test(s)),
      ...Object.keys(next.constantStats || {}).filter(s => /^base_number_of_.*_allowed$/.test(s)),
    ])];
    const durationStats = ['base_secondary_skill_effect_duration', 'base_skill_effect_duration',
      'spectres_have_base_duration_ms'];
    const durationStat = durationStats.find(s => Number.isFinite(next.constantStats?.[s]));
    const modifierStats = skillStats.filter(s => /minion.*(?:life|damage|attack_speed|cast_speed)/.test(s));
    next.actorLevelStat = actorLevelStat ?? 'levelRequirement';
    next.actorLevels = actorLevels;
    next.actorCountStats = countStats;
    next.actorLimitStats = limitStats;
    next.actorCounts = Object.fromEntries(countStats.map(s => [s, rows.map(r => r.statValues[s])]));
    next.actorLimits = Object.fromEntries(limitStats.map(s =>
      [s, rows.map(r => r.statValues[s] ?? next.constantStats?.[s] ?? null)]));
    next.actorStatModifiers = Object.fromEntries(modifierStats.map(s =>
      [s, rows.map(r => r.statValues[s])]));
    next.durationStat = durationStat ?? null;
    next.durationSeconds = durationStat ? next.constantStats[durationStat] / 1000 : null;
    next.levels = rows.map((r, i) => ({
      level: i + 1, levelRequirement: r.requirement, attributes: attributeRequirements[i],
      values: r.values, statValues: r.statValues, statInterpolation: r.statInterpolation,
      manaCost: r.manaCost, manaMultiplier: r.manaMultiplier, cost: r.sourceCosts,
      manaReservationPercent: r.manaReservationPercent,
      lifeReservationPercent: r.lifeReservationPercent,
      cooldown: r.cooldown, duration: r.duration,
      soulPreventionDuration: r.soulPreventionDuration, vaalStoredUses: r.vaalStoredUses,
      count: Object.fromEntries(countStats.map(s => [s, r.statValues[s]])),
      limit: Object.fromEntries(limitStats.map(s => [s, r.statValues[s] ?? next.constantStats?.[s] ?? null])),
      actorLevel: actorLevels[i],
    }));
    next.skillDamage = {
      baseEffectiveness: Number.isFinite(parsed.damageBase) ? parsed.damageBase : null,
      incrementalEffectiveness: Number.isFinite(parsed.growth) ? parsed.growth : null,
      levelDamageEffectiveness: rows.map(r => r.addedDamageEffectiveness),
    };
    unresolved.push(`${id}: actorProfiles 来自 minion-gem-data（新版 PoB），本批未动`);
  }
  if (id === 'divine-sentinel' && Object.hasOwn(next, 'divineSentinelAuras')) {
    const auraStats = [
      ['physical-as-fire', 'PhysicalDamageGainAsFire', 'physicalDamageGainAsFire', .01],
      ['physical-as-lightning', 'PhysicalDamageGainAsLightning', 'physicalDamageGainAsLightning', .01],
      ['life-regen', 'LifeRegenPercent', 'lifeRegenerationPct', 1],
      ['mana-regen', 'ManaRegen', 'manaRegenerationPct', 1],
      ['chaos-resistance', 'ChaosResist', 'chaosResistance', 1],
      ['reduced-curse-effect', 'CurseEffectOnSelf', 'curseEffectIncPct', 1],
    ];
    const auras = auraStats.map(([aid, stat, key, scale]) => {
      const value = Number(skill.block.match(
        new RegExp('mod\\("' + stat + '", "(?:BASE|INC)", ([+-]?[\\d.]+)'))?.[1]);
      return Number.isFinite(value) ? {id: aid, [key]: value * scale} : null;
    });
    if (auras.every(Boolean)) next.divineSentinelAuras = auras;
    else unresolved.push('divine-sentinel: 光环值在 3.19 源码未解析到，保留现状');
  }
  aligned.push(id);
  output[id] = next;
}

const entries = Object.entries(output).map(([id, entry]) => `  ${JSON.stringify(id)}: ${JSON.stringify(entry)}`);
const generated = `// Generated by tools/import-gem-levels.mjs from local PoB Gems.lua, Misc.lua, Skills/*.lua and minion-gem-data.mjs.
// Numeric fields of gems that existed in PoE 3.19 are aligned to Path of
// Building v2.21.1 by tools/align-gem-levels-319.mjs (2026-12-30); gems
// introduced after 3.19 keep newer data for existing stock only.
export const DAMAGE_BASE = ${DAMAGE_BASE};
export const DAMAGE_INCREMENT = ${DAMAGE_INCREMENT};
export const GEM_LEVEL_SOURCE_SHA256 = ${JSON.stringify(sourceHashes, null, 2)};
export const GEM_LEVEL_LEGACY_EFFECTS = ${JSON.stringify(GEM_LEVEL_LEGACY_EFFECTS, null, 2)};
export const GEM_LEVEL_DATA = {
${entries.join(',\n')}
};
export const GEM_LEVEL_SOURCE_EXCLUSIONS = {};
`;
const outUrl = new URL('../src/data/gem-level-data.mjs', import.meta.url);
if (process.argv.includes('--check')) {
  const existing = (await readFile(outUrl, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(existing === generated, 'Run node tools/align-gem-levels-319.mjs <pob-v2.21.1-dir>');
} else {
  await writeFile(outUrl, generated);
}
console.log(`aligned to 3.19: ${aligned.length}; kept (not in 3.19): ${kept.length}`);
if (process.argv.includes('--report')) {
  console.log('\n-- kept, not in 3.19 --\n' + kept.join('\n'));
  console.log('\n-- unresolved fields --\n' + [...new Set(unresolved)].join('\n'));
}
