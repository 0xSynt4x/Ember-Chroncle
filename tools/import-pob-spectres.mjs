// node tools/import-pob-spectres.mjs [--check]
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {MINION_ACTION_DOT_SOURCES} from '../src/data/minion-action-dots.mjs';

const root = new URL('../PathOfBuilding-dev/src/', import.meta.url);
const output = new URL('../src/data/spectre-catalog.mjs', import.meta.url);

function tableEnd(source, open) {
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (let index = open; index < source.length; index++) {
    const character = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character.charCodeAt(0) === 92) escaped = true;
      else if (character === quote) quote = '';
    } else if (character === '"' || character === "'") quote = character;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return index;
  }
  throw new Error('Unclosed PoB source table');
}

function records(source, tableName) {
  const pattern = new RegExp(tableName + '\\["([^"]+)"\\]\\s*=\\s*\\{', 'g');
  return new Map([...source.matchAll(pattern)].map(match => {
    const open = source.indexOf('{', match.index);
    return [match[1], source.slice(open + 1, tableEnd(source, open))];
  }));
}

function tableBody(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*\\{'));
  if (!match) return '';
  const open = source.indexOf('{', match.index);
  return source.slice(open + 1, tableEnd(source, open));
}

function number(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)'));
  return match ? Number(match[1]) : undefined;
}

function string(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*("(?:\\\\.|[^"\\\\])*")'));
  return match ? JSON.parse(match[1]) : undefined;
}

function strings(source) {
  return [...source.matchAll(/"((?:\\.|[^"\\])*)"/g)].map(match => JSON.parse('"' + match[1] + '"'));
}

function actionMode(source, skillTypes, nativeParts, hasNativeDot) {
  const flags = new Set([...tableBody(source, 'baseFlags').matchAll(/(\w+)\s*=\s*true/g)].map(match => match[1]));
  const hasDirectDamage = skillTypes.includes('Damage') || Boolean(nativeParts);
  const attack = flags.has('attack') || skillTypes.includes('Attack');
  const spell = flags.has('spell') || skillTypes.includes('Spell');
  if (!hasDirectDamage && spell) return hasNativeDot ? 'spell' : 'none';
  if (spell) return 'spell';
  if (attack && (flags.has('projectile') || skillTypes.includes('Projectile')) &&
      !(flags.has('melee') || skillTypes.includes('Melee'))) return 'ranged';
  if (attack) return 'melee';
  return hasNativeDot ? 'spell' : 'none';
}

function parsedSkillTypes(source) {
  return [...tableBody(source, 'skillTypes').matchAll(/\[SkillType\.(\w+)\]\s*=\s*true/g)]
    .map(match => match[1]);
}

function parsedConstantStats(source) {
  return Object.fromEntries([...tableBody(source, 'constantStats').matchAll(
    /\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\}/g,
  )].map(match => [match[1], Number(match[2])]));
}

function parsedLevelRows(source, stats) {
  const levels = tableBody(source, 'levels');
  return [...levels.matchAll(/\[\s*(\d+)\s*\]\s*=\s*\{/g)].map(match => {
    const open = levels.indexOf('{', match.index);
    const body = levels.slice(open + 1, tableEnd(levels, open));
    const assignment = body.search(/[A-Za-z_]\w*\s*=/);
    const values = (assignment < 0 ? body : body.slice(0, assignment)).split(',')
      .map(value => value.trim()).filter(Boolean).map(Number);
    const statValues = Object.fromEntries(stats.flatMap((stat, index) =>
      Number.isFinite(values[index]) ? [[stat, values[index]]] : [],
    ));
    return {
      level:Number(match[1]),
      levelRequirement:number(body, 'levelRequirement') ?? 0,
      statValues,
    };
  });
}

function bleedChanceFromBaseMods(baseMods) {
  const match = baseMods.match(/mod\("BleedChance",\s*"BASE",\s*([+-]?(?:\d+\.?\d*|\.\d+))/);
  return match ? Number(match[1]) : undefined;
}

function physicalConversion(baseMods) {
  return Object.fromEntries([...baseMods.matchAll(
    /mod\("PhysicalDamageConvertTo(Fire|Cold|Lightning|Chaos)",\s*"BASE",\s*([+-]?(?:\d+\.?\d*|\.\d+))/g,
  )].map(match => [match[1].toLowerCase(), Number(match[2])]));
}

function sourceChannelData(source, baseMods, sourceStats, parsedRows) {
  const stageMore = baseMods.match(
    /mod\("Damage",\s*"MORE",\s*([+-]?(?:\d+\.?\d*|\.\d+))[\s\S]*?var\s*=\s*"KaomFireBeamTotemStage"[\s\S]*?base\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+))[\s\S]*?limit\s*=\s*(\d+)/,
  );
  const exposure = tableBody(source, 'statMap').match(
    /\["(fire_beam_enemy_fire_resistance_%_per_stack)"\]\s*=\s*\{[\s\S]*?effectStackLimit\s*=\s*(\d+)/,
  );
  if (!stageMore && !exposure) return undefined;

  const exposureStat = exposure?.[1];
  const exposurePerStackPct = exposureStat
    ? sourceStats[exposureStat] ?? parsedRows.find(row => Number.isFinite(row.statValues[exposureStat]))?.statValues[exposureStat] ?? null
    : null;
  return {
    castTimeSeconds:number(source, 'castTime') ?? null,
    maxStages:stageMore ? Number(stageMore[3]) : null,
    stageDamageMorePct:stageMore ? Number(stageMore[1]) : null,
    stageDamageMoreBasePct:stageMore ? Number(stageMore[2]) : null,
    fireBeamAdditionalStackDamagePct:sourceStats['fire_beam_additional_stack_damage_+%_final'] ?? null,
    fireExposure:exposure ? {
      stat:exposureStat,
      stackLimit:Number(exposure[2]),
      perStackPct:exposurePerStackPct,
    } : null,
  };
}

function applyPhysicalConversion(parts, conversion) {
  if (!parts || !Object.keys(conversion).length) return parts;
  const result = {...parts};
  const physical = result.physical || 0;
  const converted = Object.values(conversion).reduce((sum, value) => sum + value, 0);
  result.physical = physical * Math.max(0, 1 - converted / 100);
  for (const [type, value] of Object.entries(conversion)) {
    result[type] = (result[type] || 0) + physical * value / 100;
  }
  return result;
}

function lifeScaledDamageParts(baseMods) {
  const ranges = new Map();
  const pattern = /skill\(\"(Physical|Fire|Cold|Lightning|Chaos)(Min|Max)\",\s*1,\s*\{\s*type\s*=\s*\"PerStat\",\s*stat\s*=\s*\"Life\",\s*div\s*=\s*(\d+)\s*\}\s*\)/g;
  for (const match of baseMods.matchAll(pattern)) {
    const type = match[1].toLowerCase();
    const bound = match[2] === 'Min' ? 'min' : 'max';
    const fraction = 1 / Number(match[3]);
    const range = ranges.get(type) || {};
    range[bound] = fraction;
    ranges.set(type, range);
  }
  return Object.fromEntries([...ranges].flatMap(([type, range]) =>
    Number.isFinite(range.min) && range.min === range.max ? [[type, range.min]] : [],
  ));
}

function scorchChancePct(baseMods) {
  const match = baseMods.match(/mod\(\"EnemyScorchChance\",\s*\"BASE\",\s*([+-]?(?:\d+\.?\d*|\.\d+))/);
  return match ? Number(match[1]) : undefined;
}

function nativeDamageParts(stats, values) {
  const native = {};
  for (const [index, stat] of stats.entries()) {
    const type = stat.match(/(?:minimum|maximum)_base_(physical|fire|cold|lightning|chaos)_damage/)?.[1];
    if (type && Number.isFinite(values[index])) native[type] = (native[type] || 0) + values[index] / 2;
  }
  const nativeTotal = Object.values(native).reduce((sum, value) => sum + value, 0);
  const parts = nativeTotal > 0
    ? Object.fromEntries(Object.entries(native).map(([type, value]) => [type, value / nativeTotal]))
    : undefined;
  return parts;
}

function skillDamageParts(skillTypes, stats, values) {
  const native = nativeDamageParts(stats, values);
  if (native) return native;
  const types = ['Physical', 'Fire', 'Cold', 'Lightning', 'Chaos']
    .filter(type => skillTypes.includes(type));
  return types.length === 1 ? {[types[0].toLowerCase()]: 1} : undefined;
}

function exportSkillRecords(source) {
  const result = new Map(source.split(/^#skill\s+/m).slice(1).map(block => {
    const [header, ...lines] = block.split(/\r?\n/);
    const [id, ...name] = header.trim().split(/\s+/);
    const flags = lines.find(line => line.startsWith('#flags '))?.slice(7).trim().split(/\s+/).filter(Boolean) || [];
    return [id, {id, name: name.join(' ') || id, flags}];
  }));
  for (const [id, body] of recordsFromText(source, 'skills')) {
    const skillTypes = parsedSkillTypes(body);
    const flags = [...tableBody(body, 'baseFlags').matchAll(/(\w+)\s*=\s*true/g)].map(match => match[1]);
    result.set(id, {...result.get(id), id, name: string(body, 'name') || result.get(id)?.name || id,
      flags: flags.length ? flags : result.get(id)?.flags || [], skillTypes, exportedDefinition: true});
  }
  return result;
}

function recordsFromText(source, tableName) {
  const pattern = new RegExp(tableName + '\\["([^"]+)"\\]\\s*=\\s*\\{', 'g');
  return [...source.matchAll(pattern)].map(match => {
    const open = source.indexOf('{', match.index);
    return [match[1], source.slice(open + 1, tableEnd(source, open))];
  });
}

function unresolvedReason(id, exportInfo) {
  const flags = new Set(exportInfo?.flags || []);
  const identity = `${id} ${exportInfo?.name || ''}`;
  const movement = flags.has('movement') || /(?:Teleport|Dodge|Dash|Leap|Emerge|Walk|Move|Blink|Charge|Flicker)/i.test(identity);
  const collisionAttack = flags.has('attack') || /(?:Slam|Slash|Thrust|Strike|Impact|Explosion|Attack)/i.test(identity);
  if (movement && collisionAttack) {
    return {category: 'movement-attack-unresolved', reason: 'PoB lists a movement attack, but the local spectre skill data has no numeric hit record. The idle runtime cannot infer its damage and does not simulate the movement path or collision timing.'};
  }
  if (movement) {
    return {category: 'movement', reason: 'PoB lists a movement action, but the local spectre skill data has no numeric hit record. The idle engine only models fixed travel time and cannot reproduce its movement path or collision hits.'};
  }
  if (['buff', 'aura', 'curse', 'warcry'].some(flag => flags.has(flag)) ||
      /(?:Aura|Curse|Warcry|EnduringCry|Enfeeble|TemporalChains|Vulnerability|Frenzy|Power|Taunt|Heal|ImmortalCall|ProximityShield|ColdResist|FireResist|Haste|Enrage|Buff|ResistAura)/i.test(identity)) {
    return {category: 'support-or-defense', reason: 'PoB lists a buff, curse, heal, or defensive action, but the local spectre skill data has no effect values. The single-enemy summon runtime does not model this action’s ally targeting, protection, or full buff state.'};
  }
  if (/^(?:EmptyAction|DoLiterallyNothing|GoatmanWait|MonsterWait|ChangeToStance)/i.test(id)) {
    return {category: 'no-damage-action', reason: 'This PoB action is an empty, wait, or stance-switch action. It has no local damage definition and does not produce a direct hit for the current single-enemy runtime.'};
  }
  if (/(?:Summon|Spawn|Revive)/i.test(identity)) {
    return {category: 'secondary-summon', reason: 'PoB lists an action that summons, spawns, or revives another actor, but provides no local damage/action record. The runtime does not create nested spectre actors from another spectre’s action.'};
  }
  if (/(?:Bomb|Explode|Explosion|Detonate|Suicide|Kamikaze)/i.test(identity)) {
    return {category: 'triggered-explosion', reason: 'PoB lists an explosion or detonation action, but no local damage payload or trigger timing exists. The runtime cannot reproduce its death, fuse, corpse, or spawned-object condition.'};
  }
  if (/(?:Barrage|Projectile|Fireball|Mortar|Nova|Beam|Laser|Spray|Shotgun|Cascade|Geyser|Snipe|Breathe|Geometry)/i.test(identity)) {
    return {category: 'multi-target-or-projectile', reason: 'PoB lists a projectile, area pattern, or multi-hit action, but no local numerical skill definition provides damage and hit count. The runtime cannot reproduce its target geometry or overlapping hits.'};
  }
  if (['area', 'projectile', 'chaining', 'nova'].some(flag => flags.has(flag))) {
    return {category: 'multi-target-or-projectile', reason: 'PoB export identifies an area or projectile action, but its numeric spectre skill record is absent. The runtime attacks one current enemy and cannot reproduce extra targets, chaining, projectile overlap, or area placement.'};
  }
  return {category: 'damage-source-unavailable', reason: 'PoB lists this actor action, but no matching numeric record exists in local Data/Skills. Its damage type, hit scaling, and cooldown cannot be imported reliably.'};
}

function actionData(id, source, sourceFile) {
  const stats = strings(tableBody(source, 'stats'));
  const skillTypes = parsedSkillTypes(source);
  const baseMods = tableBody(source, 'baseMods');
  const constantStats = parsedConstantStats(source);
  const parsedRows = parsedLevelRows(source, stats);
  const levels = tableBody(source, 'levels');
  const firstLevelEntry = levels.match(/\[\s*\d+\s*\]\s*=\s*\{/);
  const firstLevelOpen = firstLevelEntry ? levels.indexOf('{', firstLevelEntry.index) : -1;
  const firstLevel = firstLevelOpen < 0 ? '' : levels.slice(firstLevelOpen + 1, tableEnd(levels, firstLevelOpen));
  const assignment = firstLevel.search(/[A-Za-z_]\w*\s*=/);
  const values = (assignment < 0 ? firstLevel : firstLevel.slice(0, assignment)).split(',')
    .map(value=>value.trim()).filter(Boolean).map(Number);
  const sourceStats = {...constantStats};
  for (const [index, stat] of stats.entries()) {
    if (Number.isFinite(values[index])) sourceStats[stat] = values[index];
  }
  for (const stat of ['spell_damage_modifiers_apply_to_skill_dot','projectile_damage_modifiers_apply_to_skill_dot']) {
    if (stats.includes(stat)) sourceStats[stat] = 1;
  }
  const levelledEffectStats = new Set([
    ...MINION_ACTION_DOT_SOURCES.map(source => source.stat),
    'base_skill_effect_duration',
    'active_skill_bleeding_damage_+%_final',
    'active_skill_poison_damage_+%_final',
    'active_skill_ignite_damage_+%_final',
  ]);
  const levelRowsDiffer = parsedRows.length > 1 && stats.some(stat =>
    levelledEffectStats.has(stat) && parsedRows.some(row => row.statValues[stat] !== parsedRows[0].statValues[stat]),
  );
  const dotSources = MINION_ACTION_DOT_SOURCES.filter(definition =>
    sourceStats[definition.stat] > 0 || parsedRows.some(row => row.statValues[definition.stat] > 0));
  const sourceLevelRows = levelRowsDiffer || dotSources.length > 0 && parsedRows.length > 1 ? parsedRows : undefined;
  const bleedChancePct = bleedChanceFromBaseMods(baseMods);
  if (bleedChancePct !== undefined) sourceStats['bleed_on_hit_with_attacks_%'] = bleedChancePct;
  const sourceStatInterpolation = firstLevel.match(/statInterpolation\s*=\s*\{([^}]*)\}/)?.[1]
    .split(',').map(value => Number(value.trim())).filter(Number.isFinite) || [];
  const damageConversion = physicalConversion(baseMods);
  const channelData = sourceChannelData(source, baseMods, sourceStats, parsedRows);
  for (const [stat, value] of Object.entries(constantStats)) {
    const match = stat.match(/^(?:skill|base)_physical_damage_%_to_convert_to_(fire|cold|lightning|chaos)$/);
    if (match && value > 0) damageConversion[match[1]] = (damageConversion[match[1]] || 0) + value;
  }
  let finalDamageParts = nativeDamageParts(stats, values);
  if (!finalDamageParts && Object.keys(damageConversion).length) finalDamageParts = {physical: 1};
  const explicitHitValues = stats.flatMap((stat, index) =>
    /(?:minimum|maximum)_base_(physical|fire|cold|lightning|chaos)_damage/.test(stat) && Number.isFinite(values[index])
      ? [values[index]] : []);
  const explicitZeroHit = explicitHitValues.length > 0 && explicitHitValues.every(value => value === 0);
  if (!finalDamageParts && !explicitZeroHit) finalDamageParts = skillDamageParts(skillTypes, stats, values);
  finalDamageParts = applyPhysicalConversion(finalDamageParts, damageConversion);
  const skillName = string(source, 'name') || id;
  const onDeath = /on death/i.test(skillName);
  const lifeScaledDamage = onDeath ? lifeScaledDamageParts(baseMods) : undefined;
  const scorchChance = onDeath ? scorchChancePct(baseMods) : undefined;
  if (Object.keys(lifeScaledDamage || {}).length) {
    const total = Object.values(lifeScaledDamage).reduce((sum, value) => sum + value, 0);
    finalDamageParts = Object.fromEntries(Object.entries(lifeScaledDamage).map(([type, value]) => [type, value / total]));
  }
  const baseEffectiveness = number(source, 'baseEffectiveness');
  const damageEffectiveness = number(firstLevel, 'damageEffectiveness');
  const baseMultiplier = number(firstLevel, 'baseMultiplier');
  const cooldown = number(firstLevel, 'cooldown') ?? number(source, 'cooldown');
  const dpsMultiplier = Number(source.match(/skill\("dpsMultiplier",\s*([+-]?(?:\d+\.?\d*|\.\d+))/)?.[1] || 1);
  const hasNativeDot = dotSources.length > 0 && sourceStats.base_skill_effect_duration > 0;
  const directParts = nativeDamageParts(stats, values);
  const mode = onDeath && Object.keys(lifeScaledDamage || {}).length
    ? 'area' : actionMode(source, skillTypes, directParts, hasNativeDot);
  const selectedMultiplier = damageEffectiveness > 0 ? damageEffectiveness :
    baseMultiplier > 0 ? baseMultiplier : baseEffectiveness > 0 ? baseEffectiveness : 1;
  const scaledMultiplier = selectedMultiplier * dpsMultiplier;
  const flags = [...tableBody(source, 'baseFlags').matchAll(/(\w+)\s*=\s*true/g)].map(match => match[1]);
  const hasDirectHit = flags.includes('attack') || skillTypes.includes('Attack') || Boolean(directParts) ||
    skillTypes.includes('Damage') && !explicitZeroHit;
  const corruptedBloodPercent = sourceStats['corrupted_blood_on_hit_%_average_damage_to_deal_per_minute_per_stack'];
  const hasCorruptedBlood = Number.isFinite(corruptedBloodPercent) && corruptedBloodPercent > 0 &&
    sourceStats.corrupted_blood_on_hit_duration > 0 && sourceStats.corrupted_blood_on_hit_num_stacks > 0;
  const supportsCorruptedBlood = hasCorruptedBlood && mode !== 'none' && hasDirectHit;
  const trigger = onDeath ? 'on-death' : mode === 'none' ? 'utility' : 'actor-ai';
  const runtimeLimitations = [];
  if (onDeath && mode === 'none') runtimeLimitations.push({id: 'on-death-trigger', reason: 'This effect requires the spectre to die. The current runtime does not trigger actions from minion death.'});
  else if (mode === 'none') runtimeLimitations.push({id: 'non-damaging-action', reason: 'PoB provides no executable direct hit or finite-duration native DoT for this action. The current runtime does not model its utility, buff, defensive, or indefinite aura effect.'});
  if (mode !== 'none' && (skillTypes.includes('Area') || flags.includes('area'))) {
    const reason = onDeath && lifeScaledDamage
      ? 'The single-target runtime applies this death explosion to the current enemy. It does not model enemy positions or select additional enemies by the PoB radius.'
      : 'The runtime applies supported hits and native DoTs to the current enemy. It does not model area placement or hit additional enemies in the area.';
    runtimeLimitations.push({id: 'area-targeting', reason});
  }
  if (flags.includes('trap') && sourceStats.base_trap_duration > 0) {
    runtimeLimitations.push({id: 'trap-timing', reason: 'The runtime resolves this trap action at actor-AI action time. It does not model trap placement, arming, target triggering, or the imported fuse delay.'});
  }
  if (skillTypes.includes('Movement')) {
    runtimeLimitations.push({id: 'movement-path', reason: 'PoB marks this action as movement-based. The runtime applies its supported hit and native DoT damage to the current enemy, but does not move the spectre or simulate travel time, path collision, or contact timing.'});
  }
  if ((mode === 'ranged' || mode === 'spell') && (flags.includes('projectile') || skillTypes.includes('Projectile'))) {
    runtimeLimitations.push({id: 'projectile-geometry', reason: 'The runtime applies damage to the current enemy. It does not simulate projectile travel, pierce, fork, chain, or overlapping projectiles.'});
  }
  if (skillTypes.includes('Channel')) {
    runtimeLimitations.push({id: 'channel-timing', reason: channelData
      ? 'PoB records castTime ' + channelData.castTimeSeconds + 's and a ' + channelData.maxStages + '-stage damage multiplier, but CalcPerform only selects the configured or maximum stage count; it does not define a stage-growth interval or target-contact schedule. The runtime therefore applies the source DoT once per actor-AI action without inferring stage accumulation or reset timing.'
      : 'The runtime applies supported damage at actor-AI action time. It does not simulate channel maintenance, channel stages, or repeated channel hits.'});
  }
  if (channelData?.fireExposure && channelData.fireExposure.perStackPct === null) {
    runtimeLimitations.push({id: 'fire-exposure-value', reason: 'PoB maps ' + channelData.fireExposure.stat + ' to enemy FireResist with a ' + channelData.fireExposure.stackLimit + '-stack cap, but this action source has no numeric per-stack value. The runtime does not apply an invented Fire Exposure amount at maximum stages.'});
  }
  if (hasCorruptedBlood && !supportsCorruptedBlood) {
    runtimeLimitations.push({id: 'corrupted-blood', reason: 'This PoB field is a percentage of hit damage per stack, not flat native per-minute damage. The runtime does not implement this action’s Corrupted Blood application or stack rules.'});
  }
  if (dotSources.length || skillTypes.includes('DamageOverTime') || skillTypes.includes('Duration')) {
    const hasSupportedDot = mode !== 'none' && (hasNativeDot || supportsCorruptedBlood);
    const hasSupportedBleed = mode !== 'none' && finalDamageParts?.physical > 0 &&
      Number.isFinite(sourceStats['active_skill_bleeding_damage_+%_final']) &&
      sourceStats['bleed_on_hit_with_attacks_%'] > 0;
    const damageTypes = [...new Set(dotSources.map(source => source.damageType))].join(', ');
    const reason = hasSupportedDot && supportsCorruptedBlood
      ? 'The runtime applies imported Corrupted Blood as physical DoT stacks' +
        (damageTypes ? ' alongside native ' + damageTypes + ' per-minute damage' : '') +
        ' on the current enemy for the imported duration. It does not model additional targets.'
      : hasSupportedDot
      ? `The runtime resolves imported ${damageTypes} per-minute damage as one strongest-instance native DoT per damage type on the current enemy for the imported duration, alongside any direct hit. It does not model ground placement, overlapping areas, or additional targets.`
      : dotSources.length
        ? `PoB provides native ${damageTypes} per-minute damage without a finite skill-effect duration. The runtime does not infer an aura lifetime or ground duration and does not apply that native DoT.`
      : hasSupportedBleed
        ? 'The runtime applies the imported bleed chance and actor-level bleed multiplier after a hit on the current enemy, including the existing moving-target and aggravated-bleed rules. It does not model projectile collision geometry or additional targets.'
        : 'The runtime applies any supported direct hit. It does not model this action’s persistent area or repeated damage over time.';
    runtimeLimitations.push({id: 'persistent-damage', reason});
  }
  if (onDeath && !Object.keys(lifeScaledDamage || {}).length) runtimeLimitations.push({id: 'life-scaled-explosion', reason: 'PoB scales this explosion from the spectre’s life. The current action data has no complete Life-based damage payload.'});
  if (scorchChance > 0) runtimeLimitations.push({id: 'scorch-magnitude', reason: 'PoB gives this explosion a ' + scorchChance + '% chance to Scorch, but the current enemy model has no ailment-threshold-based Scorch magnitude. The runtime does not invent a resistance penalty.'});
  return {id, sourceFile, actionMode: mode, trigger,
    ...(Object.keys(sourceStats).length ? {sourceStats, sourceStatInterpolation, sourceStatsActorLevelScaled: false} : {}),
    ...(sourceLevelRows ? {sourceLevelRows} : {}),
    ...(baseEffectiveness !== undefined ? {sourceBaseEffectiveness: baseEffectiveness} : {}),
    ...(number(source, 'incrementalEffectiveness') !== undefined
      ? {sourceIncrementalEffectiveness: number(source, 'incrementalEffectiveness')} : {}),
    ...(skillTypes.length ? {skillTypes} : {}), ...(flags.length ? {sourceFlags: flags} : {}),
    ...(skillTypes.includes('DamageOverTime') || dotSources.length
      ? {damageOverTime: true, ...(mode !== 'none' ? {skipDirectHit: !hasDirectHit} : {})} : {}),
    ...(finalDamageParts ? {damageParts: finalDamageParts} : {}),
    ...(Object.keys(lifeScaledDamage || {}).length ? {lifeScaledDamage} : {}),
    ...(scorchChance !== undefined ? {scorchChancePct: scorchChance} : {}),
    ...(Object.keys(damageConversion).length ? {damageConversion: {physical: damageConversion}} : {}),
    ...(Number.isFinite(constantStats.number_of_additional_arrows) ?
      {additionalProjectiles: constantStats.number_of_additional_arrows} : {}),
    ...(channelData ? {sourceChannelData: channelData} : {}),
    ...(scaledMultiplier !== 1 ? {baseMultiplier: scaledMultiplier} : {}),
    ...(cooldown !== undefined ? {cooldown} : {}),
    ...(runtimeLimitations.length ? {runtimeLimitations} : {})};
}

const [source, exportList, exportSkillList, skillFiles] = await Promise.all([
  readFile(new URL('Data/Spectres.lua', root), 'utf8'),
  readFile(new URL('Export/Minions/Spectres.txt', root), 'utf8'),
  readFile(new URL('Export/Skills/spectre.txt', root), 'utf8'),
  Promise.all(['spectre.lua', 'other.lua'].map(async file =>
    [file, await readFile(new URL(`Data/Skills/${file}`, root), 'utf8')])),
]);
const profileSource = records(source, 'minions');
const skillSource = new Map();
for (const [file, text] of skillFiles.sort(([left], [right]) => left === 'spectre.lua' ? -1 : right === 'spectre.lua' ? 1 : left.localeCompare(right))) {
  for (const [id, raw] of records(text, 'skills')) {
    if (!skillSource.has(id)) skillSource.set(id, {file, raw});
  }
}
const exportedSkills = exportSkillRecords(exportSkillList);
const ids = [...exportList.matchAll(/^#spectre\s+(\S+)/gm)].map(match => match[1]);
const entries = ids.map(id => {
  const raw = profileSource.get(id);
  assert.ok(raw, 'Missing PoB spectre profile ' + id);
  const skillList = strings(tableBody(raw, 'skillList'));
  const monsterTags = strings(tableBody(raw, 'monsterTags'));
  const values = {};
  for (const key of ['life', 'energyShield', 'armour', 'fireResist', 'coldResist', 'lightningResist', 'chaosResist',
    'damage', 'damageSpread', 'attackTime', 'attackRange', 'accuracy']) {
    const value = number(raw, key);
    if (value !== undefined) values[key] = value;
  }
  const reviveAfterKilledByEnemiesMs = number(raw, 'revive_spectre_if_killed_by_enemies_ms');
  const weaponTypes = ['weaponType1', 'weaponType2'].map(key => string(raw, key)).filter(Boolean);
  const actions = skillList.filter(skillId => skillSource.has(skillId))
    .map(skillId => actionData(skillId, skillSource.get(skillId).raw, skillSource.get(skillId).file));
  const unsupportedActions = skillList.filter(skillId => !skillSource.has(skillId)).map(skillId => {
    const exportInfo = exportedSkills.get(skillId);
    return {id: skillId, ...(exportInfo ? {exportName: exportInfo.name, exportFlags: exportInfo.flags} : {}),
      ...unresolvedReason(skillId, exportInfo)};
  });
  return {id, name: string(raw, 'name') || id.split('/').at(-1), monsterTags, skillList, actions, unsupportedActions,
    ...values, ...(reviveAfterKilledByEnemiesMs !== undefined ? {reviveAfterKilledByEnemiesMs} : {}),
    ...(weaponTypes.length ? {weaponTypes} : {})};
});
assert.equal(entries.length, 244);
assert.ok(entries.every(entry => Number.isFinite(entry.life) && Number.isFinite(entry.damage) && Number.isFinite(entry.attackTime)));
const generated = '// Generated by tools/import-pob-spectres.mjs from local PoB Spectres.lua, Skills/spectre.lua, Skills/other.lua, Export/Skills/spectre.txt and Export/Minions/Spectres.txt. Monster data © Grinding Gear Games.\n' +
  'export const SPECTRE_CATALOG = ' + JSON.stringify(entries, null, 2) + ';\n' +
  'export const DEFAULT_SPECTRE_ID = ' + JSON.stringify(entries[0].id) + ';\n';
if (process.argv.includes('--check')) {
  const imported = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(imported, generated, 'Imported spectre data differs from local PoB');
} else {
  await writeFile(output, generated);
}
console.log('Imported ' + entries.length + ' PoB spectre profiles and ' +
  new Set(entries.flatMap(entry => entry.actions.map(action => action.id))).size + ' action profiles');
