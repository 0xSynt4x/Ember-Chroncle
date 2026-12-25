// Regenerates src/data/cluster-jewel-data.mjs from the PoB vendor snapshot
// (../vendor/PathOfBuilding-v2.67.2, override with POB_VENDOR env):
//   src/Data/ClusterJewels.lua  - sizes, enchants, notable sort order, keystones
//   src/Data/ModJewelCluster.lua - affix pool (notables / also-grant / effect / corrupted)
//   src/TreeData/3_29/tree.lua   - notable & keystone stat lines
// Notable/enchant lines are translated with the same translator the passive
// tree uses (tools/pob-passives.mjs + src/game/passive-line-effects.mjs), so
// cluster nodes settle through passiveStats like tree nodes. Lines neither
// translator knows stay in `unsupported` and are reported, never approximated.
import {readFileSync, writeFileSync} from 'node:fs';
import {translatePassive} from './pob-passives.mjs';
import {applyPassiveLineEffects} from '../src/game/passive-line-effects.mjs';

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
  for (const m of body.matchAll(/\["(affliction_[a-z0-9_]+)"\] = \{\s+name = "([^"]+)",.*?tag = "([^"]+)",\s+stats = \{ ([^}]*) \}/gs)) {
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

// --- tree.lua: notable/keystone stat lines by name ---
const treeLua = read('src/TreeData/3_29/tree.lua');
const treeLines = new Map();
for (const m of treeLua.matchAll(/\["name"\]= "([^"]+)",\s+\["icon"\]= "[^"]+",([\s\S]*?)\["stats"\]= \{([^}]*)\}/g)) {
  if (!/\["isNotable"\]= true|\["isKeystone"\]= true/.test(m[2])) continue;
  const lines = [...m[3].matchAll(/"([^"]+)"/g)].map(x => x[1].replace(/\\n/g, '\n'));
  if (!treeLines.has(m[1])) treeLines.set(m[1], lines);
}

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
for (const name of Object.keys(notableSortOrder)) {
  const lines = treeLines.get(name);
  if (!lines) throw new Error(`Cluster notable missing from tree: ${name}`);
  notables[name] = {...translate(name, lines), sortOrder: notableSortOrder[name]};
}
const keystones = {};
for (const name of keystoneNames) {
  const lines = treeLines.get(name);
  if (!lines) throw new Error(`Cluster keystone missing from tree: ${name}`);
  keystones[name] = translate(name, lines);
}
for (const size of Object.values(sizes))
  for (const enchant of size.enchants)
    Object.assign(enchant, translate(enchant.name, enchant.lines), {id: enchant.id, tag: enchant.tag});

const header = `// GENERATED by tools/import-cluster-jewels.mjs from PoB vendor v2.67.2
// (ClusterJewels.lua / ModJewelCluster.lua / TreeData 3_29). Do not edit.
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
