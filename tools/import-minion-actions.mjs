// node tools/import-minion-actions.mjs [--check]
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';

const sourceRoot = new URL('../PathOfBuilding-dev/src/Data/', import.meta.url);
const output = new URL('../src/data/minion-action-data.mjs', import.meta.url);

function tableEnd(source, open) {
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = open; index < source.length; index++) {
    const character = source[index];
    if (quoted) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') quoted = false;
    } else if (character === '"') quoted = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return index;
  }
  throw new Error('Unclosed PoB source table');
}

function tableBody(source, name) {
  const match = source.match(new RegExp('\\b' + name + '\\s*=\\s*\\{'));
  if (!match) return '';
  const open = source.indexOf('{', match.index);
  return source.slice(open + 1, tableEnd(source, open));
}

function number(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)'));
  return match ? Number(match[1]) : undefined;
}

function string(source, key) {
  return JSON.parse(source.match(new RegExp('\\b' + key + '\\s*=\\s*("(?:\\\\.|[^"\\\\])*")'))?.[1] || 'null');
}

function strings(source) {
  return [...source.matchAll(/"((?:\\.|[^"\\])*)"/g)].map(match => JSON.parse(`"${match[1]}"`));
}

function sourceRecords(source, prefix) {
  return Object.fromEntries([...source.matchAll(new RegExp('^' + prefix + '\\["([^"]+)"\\]\\s*=\\s*\\{', 'gm'))].map(match => {
    const open = source.indexOf('{', match.index);
    return [match[1], source.slice(open + 1, tableEnd(source, open))];
  }));
}

function levelRows(source, stats) {
  const body = tableBody(source, 'levels');
  return [...body.matchAll(/^\s*\[(\d+)\]\s*=\s*\{/gm)].map(match => {
    const open = body.indexOf('{', match.index);
    const raw = body.slice(open + 1, tableEnd(body, open));
    const assignment = raw.search(/[A-Za-z_]\w*\s*=/);
    const preamble = assignment < 0 ? raw : raw.slice(0, assignment);
    const values = preamble.split(',').map(value => value.trim()).filter(Boolean).map(Number);
    const result = {level: Number(match[1]), statValues: Object.fromEntries(stats.slice(0, values.length).map((stat, index) => [stat, values[index]]))};
    for (const key of ['levelRequirement', 'baseMultiplier', 'damageEffectiveness', 'cooldown', 'critChance', 'attackSpeedMultiplier']) {
      const value = number(raw, key);
      if (value !== undefined) result[key] = value;
    }
    result.statInterpolation = tableBody(raw, 'statInterpolation').split(',').map(value => value.trim()).filter(Boolean).map(Number);
    return result;
  });
}

function actionData(id, source) {
  const stats = strings(tableBody(source, 'stats'));
  const result = {id, name: string(source, 'name')};
  for (const key of ['baseEffectiveness', 'incrementalEffectiveness', 'castTime']) {
    const value = number(source, key);
    if (value !== undefined) result[key] = value;
  }
  result.skillTypes = [...tableBody(source, 'skillTypes').matchAll(/\[SkillType\.(\w+)\]\s*=\s*true/g)].map(match => match[1]);
  result.baseFlags = [...tableBody(source, 'baseFlags').matchAll(/(\w+)\s*=\s*true/g)].map(match => match[1]);
  result.constantStats = Object.fromEntries([...tableBody(source, 'constantStats').matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\}/g)].map(match => [match[1], Number(match[2])]));
  result.modifiers = [...tableBody(source, 'baseMods').matchAll(/mod\("([^"]+)",\s*"([^"]+)",\s*([+-]?(?:\d+\.?\d*|\.\d+))/g)]
    .map(match => ({stat: match[1], type: match[2], value: Number(match[3])}));
  result.stats = stats;
  result.levelRows = levelRows(source, stats);
  return result;
}

const [actionsSource, otherActionsSource, actorsSource, constantsSource] = await Promise.all([
  readFile(new URL('Skills/minion.lua', sourceRoot), 'utf8'),
  readFile(new URL('Skills/other.lua', sourceRoot), 'utf8'),
  readFile(new URL('Minions.lua', sourceRoot), 'utf8'),
  readFile(new URL('Misc.lua', sourceRoot), 'utf8'),
]);
const actions = {...sourceRecords(otherActionsSource, 'skills'), ...sourceRecords(actionsSource, 'skills')};
const actors = sourceRecords(actorsSource, 'minions');
const actorIds = [...new Set(MINION_GEM_DATA.flatMap(gem => Object.keys(gem.pob.actors || {})))].sort();
const skillIds = [...new Set(MINION_GEM_DATA.flatMap(gem => Object.values(gem.pob.actors || {}).flatMap(actor => actor.skillList || [])))].sort();
const actionRecords = Object.fromEntries(skillIds.filter(id => actions[id]).map(id => [id, actionData(id, actions[id])]));
const actorModifiers = Object.fromEntries(actorIds.map(id => [id,
  [...tableBody(actors[id], 'modList').matchAll(/mod\("([^"]+)",\s*"([^"]+)",\s*([+-]?(?:\d+\.?\d*|\.\d+)),\s*(\d+),\s*(\d+)\)/g)].map(match => ({stat: match[1], type: match[2], value: Number(match[3]), flags: Number(match[4]), keywordFlags: Number(match[5])})),
]));
const constants = Object.fromEntries(['SkillDamageBaseEffectiveness', 'SkillDamageIncrementalEffectiveness'].map(key => [key, Number(constantsSource.match(new RegExp('\\["' + key + '"\\]\\s*=\\s*([\\d.]+)'))?.[1])]));
assert.ok(Object.keys(actionRecords).length > 40);
assert.ok(Object.values(constants).every(Number.isFinite));
const generated = '// Generated by tools/import-minion-actions.mjs from local PoB Skills/minion.lua, Skills/other.lua, Minions.lua and Misc.lua.\n' +
  `export const MINION_ACTION_DATA = ${JSON.stringify(actionRecords, null, 2)};\n` +
  `export const MINION_ACTOR_MODIFIERS = ${JSON.stringify(actorModifiers, null, 2)};\n` +
  `export const MINION_SCALING_CONSTANTS = ${JSON.stringify(constants, null, 2)};\n`;
if (process.argv.includes('--check')) {
  const imported = (await readFile(output, 'utf8')).replace(/\r\n/g, '\n');
  assert.equal(imported, generated, 'Imported minion action data differs from local PoB');
} else {
  await writeFile(output, generated);
}
console.log(`Imported ${Object.keys(actionRecords).length} minion actions and ${actorIds.length} actor modifier lists`);
