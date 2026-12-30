// Align explicit/veiled/bench/essence mod data to PoB v2.21.1 (PoE 3.19).
//
// Usage: node tools/align-mods-319.mjs [--pob-dir /tmp/pob-319/src/Data] [--check]
// Reads ModItem.lua / ModVeiled.lua / ModMaster.lua / Essence.lua from the
// PoB v2.21.1 clone and the current generated table
// (src/data/pob-mod-data.mjs, newer PoB), then writes the 3.19 override
// table src/data/mod-319-overrides.mjs consumed by src/items/pob-mods.mjs.
//
// Decisions encoded here (plan/词缀数值对齐319计划.md):
// - Same-id explicit/veiled rows: v2.21.1 lines/level/group win.
// - Explicit weights: v2.21.1 weights win (275 rows; attribute/caster-weapon/
//   resistance-on-weapon/leech/reflect/quantity etc. are version changes).
//   Weight *multipliers* are NOT restored: the 580 differing rows are three
//   PoB representation patterns (has_attack_mod/has_caster_mod tags vs
//   weapon-type tags), not a game-version change; registered as unverified.
// - Rows absent from v2.21.1 are sealed from rolling/unveiling pools;
//   definitions stay registered for stock validation/settlement.
// - Veiled weights: only slot-opening differences are restored (amulet/
//   gloves/flask-charge/suppression/trigger...). Signature-member tag rows
//   (leo_veiled_prefix etc.) keep current tags: v2.21.1 used slot weights
//   as a PoB simplification, restoring them would flood the generic pool.
// - Bench rows have positional ids, so they are matched by group+lines,
//   then by group (with renamed-group aliases) + level rank. Unmatched
//   current rows are sealed; the ailment-duration-while-focused rows stay
//   sealed because bench-319-restored.mjs already carries the 3.19 form.
// - Essence guaranteed mods: v2.21.1 Essence.lua mapping wins where it
//   differs; superseded current mappings stay registered but sealed.
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {POB_MOD_ROWS, POB_VEILED_ROWS, POB_BENCH_ROWS, POB_ESSENCES,
  POB_WEIGHT_TABLES} from '../src/data/pob-mod-data.mjs';

const args = process.argv.slice(2);
const pobDir = args.includes('--pob-dir')
  ? args[args.indexOf('--pob-dir') + 1] : '/tmp/pob-319/src/Data';
const checkOnly = args.includes('--check');
const output = new URL('../src/data/mod-319-overrides.mjs', import.meta.url);

const strings = text => [...text.matchAll(/"([^"]*)"/g)].map(m => m[1]);
const field = (line, name) =>
  line.match(new RegExp(`\\b${name} = \\{([^}]*)\\}`))?.[1] || '';

function parseMods(text, bench = false) {
  const rows = [];
  for (const line of text.split('\n')) {
    if (!line.includes('type = "')) continue;
    const match = line.match(/^\s*(?:\["([^"]+)"\] = )?\{ type = "(Prefix|Suffix)", affix = "([^"]*)", (?:modTags = \{[^}]*\}, )?(.*?)statOrder(?:Key = "[^"]*", )? = \{ ([^}]*)\}, level = (\d+), group = "([^"]+)",/);
    // ModItem.lua also carries Corrupted/Synthesis/Eater/... rows; the
    // explicit pool only contains Prefix/Suffix rows.
    if (!match) continue;
    const [, id, type, name, description, , level, group] = match;
    const weightKeys = strings(field(line, 'weightKey'));
    const weightVals = field(line, 'weightVal').split(',')
      .map(s => s.trim()).filter(Boolean).map(Number);
    rows.push({
      id: bench ? String(rows.length + 1) : id,
      side: type === 'Prefix' ? 0 : 1,
      name,
      // statOrderKey strings like "1289,1291" ride along in description.
      lines: strings(description).filter(s => !/^[0-9, .]+$/.test(s)),
      level: Number(level),
      group,
      weights: weightKeys.map((key, i) => [key, weightVals[i]]),
      types: bench ? [...new Set(strings(field(line, 'types')))] : null,
    });
  }
  return rows;
}

function parseEssences(text) {
  const essences = new Map();
  for (const line of text.split('\n')) {
    const match = line.match(/^\s*\["([^"]+)"\] = \{ name = "([^"]+)", type = (\d+), tier = (\d+), mods = \{ (.*?)\}/);
    if (!match) continue;
    const mods = {};
    for (const [, baseType, modId] of match[5].matchAll(/\["([^"]+)"\] = "([^"]+)"/g))
      mods[baseType] = modId;
    essences.set(match[1], {name: match[2], mods});
  }
  return essences;
}

const [itemLua, veiledLua, masterLua, essenceLua] = await Promise.all(
  ['ModItem.lua', 'ModVeiled.lua', 'ModMaster.lua', 'Essence.lua']
    .map(file => readFile(`${pobDir}/${file}`, 'utf8')));
const oldExplicit = new Map(parseMods(itemLua).map(row => [row.id, row]));
const oldVeiled = new Map(parseMods(veiledLua).map(row => [row.id, row]));
const oldBench = parseMods(masterLua, true);
const oldEssences = parseEssences(essenceLua);

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// --- explicit -------------------------------------------------------------
const explicitOverrides = {};
const explicitSealed = [];
for (const row of POB_MOD_ROWS) {
  const old = oldExplicit.get(row[0]);
  if (!old) { explicitSealed.push(row[0]); continue; }
  const override = {};
  if (!same(old.lines, row[3])) override.lines = old.lines;
  if (old.level !== row[4]) override.level = old.level;
  if (old.group !== row[5]) override.group = old.group;
  if (!same(old.weights, POB_WEIGHT_TABLES[row[6]])) override.weights = old.weights;
  if (Object.keys(override).length) explicitOverrides[row[0]] = override;
}

// --- veiled ---------------------------------------------------------------
// The focused ailment-duration row keeps its sealed current form; the 3.19
// form already lives in bench-319-restored.mjs as a separate id.
const VEILED_ALREADY_RESTORED = new Set([
  'JunMasterVeiledStatusAilmentsYouInflictDurationWhileFocused_',
]);
const veiledOverrides = {};
const veiledSealed = [];
let veiledSignatureWeightsKept = 0;
for (const row of POB_VEILED_ROWS) {
  const old = oldVeiled.get(row[0]);
  if (!old) { veiledSealed.push(row[0]); continue; }
  if (VEILED_ALREADY_RESTORED.has(row[0])) continue;
  const override = {};
  if (!same(old.lines, row[3])) override.lines = old.lines;
  if (old.level !== row[4]) override.level = old.level;
  if (old.group !== row[5]) override.group = old.group;
  const currentWeights = POB_WEIGHT_TABLES[row[6]];
  if (!same(old.weights, currentWeights)) {
    // Signature-member tags in the current table are a representation
    // change, not a version change: keep them (see header).
    if (currentWeights.some(([tag]) => tag.includes('_veiled_')))
      veiledSignatureWeightsKept++;
    else override.weights = old.weights;
  }
  if (Object.keys(override).length) veiledOverrides[row[0]] = override;
}

// --- bench ----------------------------------------------------------------
// Renamed groups between v2.21.1 and the current table.
const BENCH_GROUP_ALIASES = {
  LocalIncreasedBlockPercentage: 'IncreasedShieldBlockPercentage',
  SpellBlockPercentagePrefix: 'SpellBlockPercentage',
  ManaAndManaCostEfficiency: 'ManaAndManaCostPercent',
};
// Sealed current rows whose 3.19 form is already restored elsewhere.
const BENCH_ALREADY_RESTORED = new Set(['599', '600', '601']);
const benchOverrides = {};
const benchSealed = [];
{
  const usedOld = new Set();
  const matched = new Map(); // current id -> old row
  // Pass 1: exact group + lines + level. Level must match: curse-effect
  // ranks shifted values between versions, so the current rank-2 line
  // equals the 3.19 rank-1 line and would otherwise steal its pairing.
  for (const row of POB_BENCH_ROWS) {
    const candidates = oldBench.filter(old => !usedOld.has(old.id) &&
      old.group === row[5] && old.level === row[4] && same(old.lines, row[3]));
    if (!candidates.length) continue;
    // Prefer the candidate whose types are closest to the current row.
    candidates.sort((a, b) =>
      a.types.filter(t => !row[11].includes(t)).length -
      b.types.filter(t => !row[11].includes(t)).length);
    usedOld.add(candidates[0].id);
    matched.set(row[0], candidates[0]);
  }
  // Pass 2: same (aliased) group, paired by level rank. Only pairs when the
  // remaining counts on both sides agree, so split/merged families (e.g.
  // two-hand mana regeneration) stay unmatched and get sealed instead of
  // being force-paired with the wrong tier.
  const remainingCurrent = POB_BENCH_ROWS.filter(row => !matched.has(row[0]));
  const byGroup = new Map();
  for (const row of remainingCurrent) {
    const group = BENCH_GROUP_ALIASES[row[5]] || row[5];
    if (!byGroup.has(group)) byGroup.set(group, []);
    byGroup.get(group).push(row);
  }
  for (const [group, rows] of byGroup) {
    const olds = oldBench.filter(old => !usedOld.has(old.id) && old.group === group);
    if (!olds.length || olds.length !== rows.length) continue;
    const sortedRows = [...rows].sort((a, b) => a[4] - b[4]);
    const sortedOlds = [...olds].sort((a, b) => a.level - b.level);
    sortedRows.forEach((row, i) => {
      usedOld.add(sortedOlds[i].id);
      matched.set(row[0], sortedOlds[i]);
    });
  }
  for (const row of POB_BENCH_ROWS) {
    if (BENCH_ALREADY_RESTORED.has(row[0])) { benchSealed.push(row[0]); continue; }
    const old = matched.get(row[0]);
    if (!old) { benchSealed.push(row[0]); continue; }
    const override = {};
    if (!same(old.lines, row[3])) override.lines = old.lines;
    if (old.level !== row[4]) override.level = old.level;
    if (old.group !== row[5]) override.group = old.group;
    if (old.side !== row[1]) override.side = old.side;
    if (!same([...old.types].sort(), [...row[11]].sort())) override.types = old.types;
    if (Object.keys(override).length) benchOverrides[row[0]] = override;
  }
}

// --- essence --------------------------------------------------------------
const essenceOverrides = {};
let essenceDiffEntries = 0;
for (const [essenceId, , , , mods] of POB_ESSENCES) {
  const old = oldEssences.get(essenceId);
  assert.ok(old, essenceId);
  const current = {};
  for (const [modId, types] of mods) for (const type of types) current[type] = modId;
  const keys = new Set([...Object.keys(current), ...Object.keys(old.mods)]);
  let differs = false;
  for (const key of keys) if (current[key] !== old.mods[key]) {
    differs = true;
    essenceDiffEntries++;
  }
  if (!differs) continue;
  const byMod = new Map();
  for (const [baseType, modId] of Object.entries(old.mods)) {
    assert.ok(oldExplicit.has(modId), `${essenceId} -> ${modId}`);
    if (!byMod.has(modId)) byMod.set(modId, []);
    byMod.get(modId).push(baseType);
  }
  essenceOverrides[essenceId] = [...byMod].map(([modId, types]) => [modId, types.sort()]);
}

const counts = {
  explicitOverrides: Object.keys(explicitOverrides).length,
  explicitSealed: explicitSealed.length,
  veiledOverrides: Object.keys(veiledOverrides).length,
  veiledSealed: veiledSealed.length,
  veiledSignatureWeightsKept,
  benchOverrides: Object.keys(benchOverrides).length,
  benchSealed: benchSealed.length,
  essenceOverrides: Object.keys(essenceOverrides).length,
  essenceDiffEntries,
};

const generated = `// Generated by tools/align-mods-319.mjs from PoB v2.21.1 (PoE 3.19)
// ModItem.lua / ModVeiled.lua / ModMaster.lua / Essence.lua.
// Item data (c) Grinding Gear Games. Do not edit by hand; rerun the tool.
//
// Counts: ${JSON.stringify(counts)}
// Sealed ids keep their definitions (stock validation/settlement) but are
// filtered out of rolling/unveiling/crafting pools by pob-mods.mjs.
export const EXPLICIT_319_OVERRIDES = ${JSON.stringify(explicitOverrides)};
export const EXPLICIT_319_SEALED = ${JSON.stringify(explicitSealed)};
export const VEILED_319_OVERRIDES = ${JSON.stringify(veiledOverrides)};
export const VEILED_319_SEALED = ${JSON.stringify(veiledSealed)};
export const BENCH_319_OVERRIDES = ${JSON.stringify(benchOverrides)};
export const BENCH_319_SEALED = ${JSON.stringify(benchSealed)};
export const ESSENCE_319_MODS = ${JSON.stringify(essenceOverrides)};
// Registered but not changed, pending user decision / unverified:
// - weight multipliers on 580 explicit rows (has_attack_mod/has_caster_mod
//   tags in v2.21.1 vs weapon-type tags now): representation change, kept.
// - veiled signature-member weights (${veiledSignatureWeightsKept} rows):
//   v2.21.1 slot weights kept out of the generic unveil pool, as now.
// - Guatelitzi's temple life/ES/regen mods: weight 0 in both tables, no
//   source in this game; no source added and no weight changed.
// - Atlas-base mod weights look high; left as-is pending decision.
// - Curse-on-hit influence mods carry increased effect in 3.19 lines but
//   remain unmapped in pob-mods (as before); no settlement channel added.
export const MOD_319_PENDING = [
  'weight-multipliers-580',
  'veiled-signature-weights',
  'guatelitzi-no-source',
  'atlas-base-weights',
  'curse-on-hit-effect-unmapped',
];
`;

if (checkOnly) {
  const current = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(current === generated,
    'Run node tools/align-mods-319.mjs to refresh the 3.19 mod overrides');
} else {
  await writeFile(output, generated);
}
console.log('3.19 mod alignment:', counts);
console.log('bench sealed:', benchSealed.join(','));
