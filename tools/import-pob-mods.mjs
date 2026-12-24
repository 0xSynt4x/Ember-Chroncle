// Run node tools/import-pob-mods.mjs [--check] against the checked-in PoB snapshot.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {ITEM_BASES, ITEM_BASE_SOURCE, UNIQUE_BASES} from '../src/data/item-base-data.mjs';

const source = 'PathOfBuilding-dev/src/Data/ModExplicit.lua';
const output = new URL('../src/data/pob-mod-data.mjs', import.meta.url);
const special = ['ModVeiled', 'ModMaster', 'Essence'].map(file => `PathOfBuilding-dev/src/Data/${file}.lua`);
const scalabilitySource = 'PathOfBuilding-dev/src/Data/ModScalability.lua';
const paths = [source, ...special, scalabilitySource, ...ITEM_BASE_SOURCE.files.map(file => `${ITEM_BASE_SOURCE.source}/${file}.lua`)];
const inputs = await Promise.allSettled(paths.map(path => readFile(new URL(`../${path}`, import.meta.url), 'utf8')));
const [lua, veiled, master, essence, scalability, ...bases] = inputs.map(input => {
  if (input.status === 'rejected') throw input.reason;
  return input.value.replaceAll('\r\n', '\n');
});

// Base rows with identical ordinary and influence tags share a pool.
const influenceKeys = {
  crusader:'crusader', redeemer:'eyrie', hunter:'basilisk', warlord:'adjudicator', shaper:'shaper', elder:'elder',
};
const tagSets = new Map();
const byName = new Map();
for (const text of bases) {
  for (const [, name, body] of text.matchAll(/^itemBases\["([^"]+)"\] = \{\n([\s\S]*?)^\}/gm)) {
    const raw = body.match(/^\s*tags = \{([^}]*)\}/m)?.[1] || '';
    const tags = [...raw.matchAll(/(\w+) = true/g)].map(match => match[1]);
    const influences = body.match(/influenceTags = \{([^}]*)\}/)?.[1] || '';
    const values = Object.fromEntries([...influences.matchAll(/(\w+) = "([^"]+)"/g)].map(([,key,value]) => [key,value]));
    const influenceTags = Object.fromEntries(Object.entries(influenceKeys).map(([key,tag]) => [key,values[tag]]));
    byName.set(name, {tags, influenceTags});
  }
}
function baseTagId(base) {
  const record = byName.get(base.english.replace(/^Two-Stone Ring \(.+\)$/, 'Two-Stone Ring'));
  assert.ok(record?.tags.includes('default'), `Missing tags on ${base.english}`);
  const key = JSON.stringify(record);
  if (!tagSets.has(key)) tagSets.set(key, tagSets.size);
  return tagSets.get(key);
}
const baseTags = ITEM_BASES.map(baseTagId);
const uniqueBaseTags = UNIQUE_BASES.map(baseTagId);

const strings = text => [...text.matchAll(/"([^"]*)"/g)].map(match => match[1]);
const field = (line, name) => line.match(new RegExp(`\\b${name} = \\{([^}]*)\\}`))?.[1] || '';
const tables = new Map();
function weights(line, name) {
  const keys = strings(field(line, `${name}Key`));
  const values = field(line, `${name}Val`).split(',').map(s => s.trim()).filter(Boolean).map(Number);
  assert.equal(keys.length, values.length, line);
  assert.ok(values.every(Number.isFinite), line);
  const table = JSON.stringify(keys.map((key, index) => [key, values[index]]));
  if (!tables.has(table)) tables.set(table, tables.size);
  return tables.get(table);
}
function restrictionFlags(lines) {
  const flags = new Set();
  for (const line of lines) {
    const normalized = line.toLowerCase();
    if (normalized === 'cannot roll attack modifiers') flags.add('noAttack');
    else if (normalized === 'cannot roll caster modifiers') flags.add('noCaster');
    else {
      const match = normalized.match(/^cannot roll modifiers of non-(fire|cold|lightning|chaos|physical) damage types$/);
      if (match) flags.add(`only${match[1][0].toUpperCase()}${match[1].slice(1)}Damage`);
    }
  }
  return [...flags];
}

function parseMods(text, bench = false) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.includes('type = "')) continue;
    const match = line.match(/^\s*(?:\["([^"]+)"\] = )?\{ type = "(Prefix|Suffix)", affix = "([^"]*)", (?:modTags = \{[^}]*\}, )?(.*?)statOrder = \{ ([^}]*)\}, level = (\d+), group = "([^"]+)",/);
    assert.ok(match, line);
    const [,sourceId,type,name,description,order,level,group] = match;
    const id = bench ? String(rows.length + 1) : sourceId;
    const lines = strings(description);
    assert.ok(id && lines.length && field(line, bench ? 'types' : 'weightKey'), line);
    const statOrder = order.split(',').map(v => v.trim()).filter(Boolean).map(Number);
    assert.ok(statOrder.every(Number.isFinite), line);
    const row = [id, type === 'Prefix' ? 0 : 1, name, lines, Number(level), group,
      weights(line, 'weight'), weights(line, 'weightMultiplier'), strings(field(line, 'modTags')), strings(field(line, 'tags')), statOrder];
    row.push(bench ? strings(field(line, 'types')) : null, restrictionFlags(lines));
    rows.push(row);
  }
  assert.equal(rows.length, text.match(/\btype = "/g).length);
  assert.equal(new Set(rows.map(row => row[0])).size, rows.length);
  return rows;
}
const rows = parseMods(lua);
const veiledRows = parseMods(veiled);
const benchRows = parseMods(master, true);
// ItemTools.formatValue limits display precision to two places. Include just
// the non-integer scales used by the three modifier tables in this snapshot.
const patterns = new Set([...rows, ...veiledRows, ...benchRows].flatMap(row => row[3])
  .filter(line => /\([\d.]+-[\d.]+\)/.test(line))
  .map(line => line.replace(/[+-]?\([\d.]+-[\d.]+\)|[+-]?\d+(?:\.\d+)?/g, '#')));
const precision = {};
const scales = {
  locations_to_metres:10, deciseconds_to_seconds:10, per_minute_to_per_second:10,
  divide_by_one_hundred:100, milliseconds_to_seconds:100, per_minute_to_per_second_2dp_if_required:100,
};
for (const line of scalability.split('\n')) {
  const pattern = line.match(/^\s*\["([^"]+)"\]/)?.[1];
  if (!patterns.has(pattern) || !line.includes('formats')) continue;
  const values = [...line.matchAll(/\{ isScalable = \w+(?:, formats = \{ ([^}]*)\})? \}/g)]
    .map(([,formats]) => Math.max(1, ...strings(formats || '').map(format => scales[format] || 1)));
  if (values.some(scale => scale > 1)) precision[pattern] = values;
}
const explicitIds = new Set(rows.map(row => row[0]));
const essences = [];
for (const line of essence.split('\n')) {
  if (!line.trim().startsWith('["')) continue;
  const match = line.match(/^\s*\["([^"]+)"\] = \{ name = "([^"]+)", type = (\d+), tier = (\d+), mods = \{ (.*?)\}/);
  assert.ok(match, line);
  const [,id,name,type,tier,mods] = match;
  const byMod = new Map();
  for (const [,baseType,modId] of mods.matchAll(/\["([^"]+)"\] = "([^"]+)"/g)) {
    assert.ok(explicitIds.has(modId), `${id} -> ${modId}`);
    if (!byMod.has(modId)) byMod.set(modId, []);
    byMod.get(modId).push(baseType);
  }
  assert.ok(byMod.size, id);
  essences.push([id, name, Number(type), Number(tier), [...byMod]]);
}
assert.equal(essences.length, essence.match(/\bmods = \{/g).length);
const metadata = {
  source, sha256:createHash('sha256').update(lua).digest('hex'),
  scalability:{source:scalabilitySource, sha256:createHash('sha256').update(scalability).digest('hex')},
  special:special.map((path,i) => ({path, count:[veiledRows,benchRows,essences][i].length,
    sha256:createHash('sha256').update([veiled,master,essence][i]).digest('hex')})),
  baseSha256:createHash('sha256').update(bases.join('')).digest('hex'),
  modCount:rows.length, restrictionModCount:[...rows,...veiledRows,...benchRows].filter(row=>row[12].length).length,
  baseCount:baseTags.length, uniqueBaseCount:uniqueBaseTags.length, copyright:'Item data (c) Grinding Gear Games',
};
assert.equal(metadata.baseSha256, ITEM_BASE_SOURCE.sha256, 'Run the PoB base importer first');
const generated = `// Generated by tools/import-pob-mods.mjs. Item data (c) Grinding Gear Games.
export const POB_MOD_SOURCE=${JSON.stringify(metadata)};
export const POB_MOD_PRECISION=${JSON.stringify(precision)};
export const POB_BASE_TAG_IDS=${JSON.stringify(baseTags)};
export const POB_UNIQUE_BASE_TAG_IDS=${JSON.stringify(uniqueBaseTags)};
export const POB_BASE_TAGS=[\n${[...tagSets.keys()].join(',\n')}\n];
export const POB_WEIGHT_TABLES=[\n${[...tables.keys()].join(',\n')}\n];
export const POB_MOD_ROWS=[\n${rows.map(row => JSON.stringify(row)).join(',\n')}\n];
export const POB_VEILED_ROWS=[\n${veiledRows.map(row => JSON.stringify(row)).join(',\n')}\n];
export const POB_BENCH_ROWS=[\n${benchRows.map(row => JSON.stringify(row)).join(',\n')}\n];
export const POB_ESSENCES=[\n${essences.map(row => JSON.stringify(row)).join(',\n')}\n];
`;
if (process.argv.includes('--check')) {
  const current = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(current === generated, 'Run node tools/import-pob-mods.mjs to refresh the PoB mod data');
} else {
  await writeFile(output, generated);
}
console.log(`${rows.length} explicit, ${veiledRows.length} veiled, ${benchRows.length} bench, ${essences.length} essences, ${tables.size} weight tables, ${baseTags.length} ordinary and ${uniqueBaseTags.length} unique-only bases in ${tagSets.size} tag sets.`);
