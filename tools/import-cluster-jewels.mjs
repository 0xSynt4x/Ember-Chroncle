// Regenerates src/data/cluster-jewel-data.mjs pinned to 3.19 (user decision
// 2026-12-28). The vendor snapshot (../vendor/PathOfBuilding-v2.67.2,
// override with POB_VENDOR env) only keeps historical tree data, so:
//   src/TreeData/3_19/tree.lua   - the 3.19 pool itself: cluster notable /
//     keystone / enchant small-passive placeholders define which notables,
//     keystones and enchants exist and their stat lines (299 notables;
//     Holy Word / Fiery Aegis / Unrestrained Focus are post-3.19 and out,
//     Rapid Infusion / Inevitable Doom are back in).
//   src/Data/ClusterJewels.lua  - sizes, enchant ids/tags, notable sort order
//   src/Data/ModJewelCluster.lua - affix pool structure and spawn weights
// The two Data files are current-version, so the pool is reconciled to 3.19:
// aura/curse medium enchants lose their Legacy marking and roll again with
// 3.19 values, post-3.19 notable mods are dropped, Unrestrained Focus's mod
// (id AfflictionNotableRapidInfusion_) grants Rapid Infusion again, and the
// curse notable mods whose weights were zeroed when the medium curse cluster
// went legacy get their level-tier peer weight back (lvl50=353, lvl68=132,
// as on Doedre's Spite / Doedre's Apathy). Inevitable Doom's mod was deleted
// outright; it is restored on the same lvl68 curse tier. Those restored
// weights are peer-tier reconstructions, not original 3.19 spawn data.
// Notable/enchant lines are translated with the same translator the passive
// tree uses (tools/pob-passives.mjs + src/game/passive-line-effects.mjs), so
// cluster nodes settle through passiveStats like tree nodes. Lines neither
// translator knows stay in `unsupported` and are reported, never approximated.
import {readFileSync, writeFileSync} from 'node:fs';
import {translatePassive} from './pob-passives.mjs';
import {applyPassiveLineEffects} from '../src/game/passive-line-effects.mjs';
import {readTree} from './import-pob-tree.mjs';

const vendor = process.env.POB_VENDOR
  || new URL('../../vendor/PathOfBuilding-v2.67.2', import.meta.url).pathname;
const read = path => readFileSync(`${vendor}/${path}`, 'utf8');

// --- ClusterJewels.lua: sizes + enchants ---
const clusterLua = read('src/Data/ClusterJewels.lua');
const sizes = {};
const parts = clusterLua.split(/\["(Small|Medium|Large) Cluster Jewel"\] = \{/);
for (let i = 1; i < parts.length; i += 2) {
  const size = parts[i].toLowerCase();
  const body = parts[i + 1].split('notableSortOrder')[0];
  const enchants = [];
  for (const m of body.matchAll(/\["(affliction_[a-z0-9_-]+)"\] = \{\s+name = "([^"]+)",.*?tag = "([^"]+)",\s+stats = \{ ([^}]*) \}/gs)) {
    enchants.push({id: m[1], name: m[2], tag: m[3],
      lines: [...m[4].matchAll(/"([^"]+)"/g)].map(x => x[1])});
  }
  const indicies = key => [...body.match(new RegExp(`${key} = \\{ ([^}]*) \\}`))[1]
    .matchAll(/\d+/g)].map(x => Number(x[0]));
  sizes[size] = {
    minNodes: Number(body.match(/minNodes = (\d+)/)[1]),
    maxNodes: Number(body.match(/maxNodes = (\d+)/)[1]),
    smallIndicies: indicies('smallIndicies'),
    notableIndicies: indicies('notableIndicies'),
    socketIndicies: indicies('socketIndicies'),
    totalIndicies: Number(body.match(/totalIndicies = (\d+)/)[1]),
    enchants,
  };
}
const sortSection = clusterLua.split('notableSortOrder = {')[1].split('keystones')[0];
const notableSortOrder = {};
for (const m of sortSection.matchAll(/\["([^"]+)"\] = (\d+)/g))
  notableSortOrder[m[1]] = Number(m[2]);
const keystoneNames = [...clusterLua.split('keystones = {')[1].split('}')[0]
  .matchAll(/"([^"]+)"/g)].map(m => m[1]);

// --- 3.19 tree.lua placeholders: the cluster pool and its stat lines ---
// Group-less nodes are the cluster placeholders: notables, keystones,
// mastery types and enchant small passives.
const placeholders = Object.values(readTree().nodes).filter(node => !node.group && node.name);
const treeLines = new Map();
for (const node of placeholders) {
  if ((node.isNotable || node.isKeystone) && !treeLines.has(node.name))
    treeLines.set(node.name, node.stats || []);
}
const clusterNotableNames = [...new Set(
  placeholders.filter(node => node.isNotable).map(node => node.name))];
const enchantLines = new Map();
for (const node of placeholders) {
  if (!node.isNotable && !node.isKeystone && !node.isMastery && node.stats?.length)
    enchantLines.set(node.name, node.stats);
}
// Sort orders for the two notables the current ClusterJewels.lua no longer
// lists: Rapid Infusion takes Unrestrained Focus's slot (same mod), and
// Inevitable Doom takes a gap in the curse block (11456/11458 are unused).
const restoredSortOrder = {'Rapid Infusion':11330, 'Inevitable Doom':11456};

// --- ModJewelCluster.lua: affix pool ---
const mods = [];
for (const line of read('src/Data/ModJewelCluster.lua').split('\n')) {
  const m = line.match(/^\t\["([^"]+)"\] = \{ type = "(\w+)", affix = "([^"]*)", (.*) \},?$/);
  if (!m) continue;
  const [, id, type, affix, rest] = m;
  const quoted = key => {
    const found = rest.match(new RegExp(`${key} = \\{([^}]*)\\}`));
    return found ? [...found[1].matchAll(/"([^"]+)"/g)].map(x => x[1]) : [];
  };
  const numbers = key => {
    const found = rest.match(new RegExp(`${key} = \\{([^}]*)\\}`));
    return found ? [...found[1].matchAll(/-?\d+/g)].map(x => Number(x[0])) : [];
  };
  mods.push({
    id, type, affix,
    lines: [...rest.split('statOrder')[0].matchAll(/"([^"]+)"/g)].map(x => x[1]),
    level: Number(rest.match(/level = (\d+)/)[1]),
    group: rest.match(/group = "([^"]+)"/)[1],
    weightKey: quoted('weightKey'), weightVal: numbers('weightVal'),
    multKey: quoted('weightMultiplierKey'), multVal: numbers('weightMultiplierVal'),
    tags: quoted('tags'),
  });
}

// --- reconcile the current affix pool to the 3.19 pool ---
const notableNameSet = new Set(clusterNotableNames);
const grantedNotable = mod => mod.lines[0]?.match(/^1 Added Passive Skill is (.+)$/)?.[1];
const curseTierWeight = level => level >= 68 ? 132 : 353;
for (let i = mods.length - 1; i >= 0; i--) {
  const mod = mods[i];
  const granted = grantedNotable(mod);
  if (granted === 'Unrestrained Focus')
    mod.lines = ['1 Added Passive Skill is Rapid Infusion'];
  else if (granted && !notableNameSet.has(granted)) { mods.splice(i, 1); continue; }
  // Legacy duplicate of Evil Eye with zeroed weights; the live mod remains.
  if (mod.id === 'AfflictionNotableWhispersofDeath') { mods.splice(i, 1); continue; }
  mod.weightKey = mod.weightKey.map(key => key.replace(/^old_do_not_use_/, ''));
  // Curse notable weights zeroed when the medium curse cluster went legacy.
  if (granted && mod.weightKey[0] === 'affliction_curse_effect' && mod.weightVal[0] === 0) {
    mod.weightVal[0] = curseTierWeight(mod.level);
    if (mod.weightKey[1] === 'affliction_curse_effect_small')
      mod.weightVal[1] = mod.weightVal[0];
  }
}
// Inevitable Doom's mod was deleted with the doom rework; restore it on the
// lvl68 curse tier, mirroring the other curse notable mods' structure.
mods.push({
  id:'AfflictionNotableInevitableDoom', type:'Prefix', affix:'Notable',
  lines:['1 Added Passive Skill is Inevitable Doom'], level:68,
  group:'AfflictionNotableInevitableDoom',
  weightKey:['affliction_curse_effect', 'affliction_curse_effect_small', 'default'],
  weightVal:[curseTierWeight(68), curseTierWeight(68), 0],
  multKey:['expansion_jewel_large', 'expansion_jewel_medium',
    'has_affliction_notable', 'expansion_jewel_small', 'default'],
  multVal:[100, 100, 0, 100, 0], tags:['has_affliction_notable'],
});

// --- translate lines into engine stats/conditions ---
function translate(name, lines) {
  const flat = lines.flatMap(line => line.split('\n'));
  const node = applyPassiveLineEffects(translatePassive({name, stats: flat}));
  const out = {name, lines: flat, stats: node.stats, description: node.description};
  if (node.conditions?.length) out.conditions = node.conditions;
  if (node.unsupported?.length) out.unsupported = node.unsupported;
  return out;
}
const notables = {};
for (const name of clusterNotableNames) {
  const lines = treeLines.get(name);
  if (!lines) throw new Error(`Cluster notable missing from 3.19 tree: ${name}`);
  const sortOrder = notableSortOrder[name] ?? restoredSortOrder[name];
  if (sortOrder === undefined) throw new Error(`Cluster notable missing sort order: ${name}`);
  notables[name] = {...translate(name, lines), sortOrder};
}
const keystones = {};
for (const name of keystoneNames) {
  const lines = treeLines.get(name);
  if (!lines) throw new Error(`Cluster keystone missing from tree: ${name}`);
  keystones[name] = translate(name, lines);
}
for (const size of Object.values(sizes))
  for (const enchant of size.enchants) {
    // 3.19: aura/curse medium enchants are ordinary rollable enchants (the
    // Legacy marking and old_do_not_use_ tag are post-3.19), and every
    // enchant's small-passive lines come from the 3.19 placeholder nodes.
    enchant.name = enchant.name.replace(/ \(Legacy\)$/, '');
    enchant.tag = enchant.tag.replace(/^old_do_not_use_/, '');
    const lines = enchantLines.get(enchant.name);
    if (!lines) throw new Error(`Cluster enchant missing from 3.19 tree: ${enchant.name}`);
    Object.assign(enchant, translate(enchant.name, lines), {id: enchant.id, tag: enchant.tag});
  }

const header = `// GENERATED by tools/import-cluster-jewels.mjs from PoB vendor v2.67.2
// (3.19 pool from TreeData/3_19/tree.lua; structure from ClusterJewels.lua /
// ModJewelCluster.lua reconciled to 3.19, see tools/import-cluster-jewels.mjs).
// Do not edit.
// Item data (c) Grinding Gear Games. Notable/enchant lines are pre-translated
// to engine stats/conditions; lines in \`unsupported\` have no engine channel
// yet and grant nothing (reported, never approximated).
`;
const body = [
  `export const CLUSTER_SIZES=${JSON.stringify(sizes)};`,
  `export const CLUSTER_NOTABLES=${JSON.stringify(notables)};`,
  `export const CLUSTER_KEYSTONES=${JSON.stringify(keystones)};`,
  `export const CLUSTER_MODS=${JSON.stringify(mods)};`,
].join('\n');
writeFileSync(new URL('../src/data/cluster-jewel-data.mjs', import.meta.url),
  `${header}${body}\n`);

const unsupported = new Map();
const collect = (owner, lines) => {
  for (const line of lines || []) {
    if (!unsupported.has(line)) unsupported.set(line, []);
    unsupported.get(line).push(owner);
  }
};
for (const [name, n] of Object.entries(notables)) collect(name, n.unsupported);
for (const [name, n] of Object.entries(keystones)) collect(name, n.unsupported);
for (const size of Object.values(sizes))
  for (const e of size.enchants) collect(`enchant:${e.id}`, e.unsupported);
console.log('sizes', Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, v.enchants.length])));
console.log('notables', Object.keys(notables).length, 'keystones', Object.keys(keystones).length,
  'mods', mods.length);
console.log('unsupported lines', unsupported.size);
for (const [line, owners] of unsupported) console.log('  ', line, '<-', owners.slice(0, 3).join(', '));
