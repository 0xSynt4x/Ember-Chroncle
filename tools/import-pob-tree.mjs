import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {translatePassive} from './pob-passives.mjs';

// The vendored PoB tree next to this repo (Ember-Chroncle/vendor);
// the old ../PathOfBuilding-dev path does not exist in this workspace.
const treePath = new URL('../../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_29/tree.lua', import.meta.url);

// The generated tree.lua has one field per line, with either keyed tables or
// sequences. Parse only data literals. No Lua interpreter is needed to rebuild.
export function readTree() {
  const lines = readFileSync(treePath, 'utf8').split(/\r?\n/);
  if (lines[0] !== 'return {') throw new Error('Unexpected tree export format');
  let index = 1;
  function table() {
    const keyed = lines[index].trimStart().startsWith('[');
    const result = keyed ? {} : [];
    for (; index < lines.length;) {
      const line = lines[index++].trim().replace(/,$/, '');
      if (line === '}') return result;
      const field = keyed && line.match(/^\[("\w+"|\d+)\]= (.*)$/);
      if (keyed && !field) throw new Error(`Unexpected tree field at line ${index}`);
      const literal = keyed ? field[2] : line;
      const value = literal === '{' ? table() : literal === '{}' ? [] : JSON.parse(literal);
      if (keyed) result[JSON.parse(field[1])] = value;
      else result.push(value);
    }
    throw new Error('Incomplete tree export');
  }
  return table();
}

export function mainPassives(tree) {
  const candidates = Object.values(tree.nodes).filter(node =>
    node.skill && node.group && !node.ascendancyName && !node.isMastery &&
    !node.isProxy && !tree.groups[node.group].isProxy
  );
  const byId = new Map(candidates.map(node => [node.skill, node]));
  const reachable = new Set(candidates.filter(node => node.classStartIndex === 0));
  for (const node of reachable) {
    for (const id of [...node.out, ...node.in]) {
      if (byId.has(+id)) reachable.add(byId.get(+id));
    }
  }
  return [...reachable];
}

const classes = ['scion','warrior','ranger','witch','duelist','templar','shadow'];
const scale = .45;
const round = value => Number(value.toFixed(3));

// PoB's 16- and 40-position rings include diagonal slots at 45° intervals.
function angleFor(positions, index) {
  if (positions === 1) return 0;
  if (positions === 16 || positions === 40) {
    const degrees = positions === 16 ? 30 : 10;
    const angles = Array.from({length: 360 / degrees}, (_, i) => i * degrees);
    angles.push(45, 135, 225, 315);
    return angles.sort((a, b) => a - b)[index] * Math.PI / 180;
  }
  return index * 2 * Math.PI / positions;
}

function kindOf(node) {
  if (node.classStartIndex != null) return 'start';
  if (node.isKeystone) return 'keystone';
  if (node.isNotable || node.isJewelSocket) return 'notable';
  if (['Strength','Dexterity','Intelligence'].includes(node.name)) return 'travel';
  return 'small';
}

// The local mastery system uses seven regions. Assign by travel cost from the
// nearest start so a notable on a winding branch belongs to its entry region.
function branchesFor(nodes, connections) {
  const starts = nodes.filter(node => node.classStartIndex != null);
  if (starts.length !== classes.length) throw new Error('Expected seven connected class starts');
  const branch = new Map(starts.map(node => [node.skill, classes[node.classStartIndex]]));
  for (const [id, region] of branch) {
    for (const next of connections.get(id)) {
      if (!branch.has(next)) branch.set(next, region);
    }
  }
  return branch;
}

export function buildTree(tree) {
  const source = mainPassives(tree);
  const ids = new Set(source.map(node => node.skill));
  const connections = new Map(source.map(node => [
    node.skill, [...node.out, ...node.in].map(Number).filter(id => ids.has(id))
  ]));
  const branches = branchesFor(source, connections);
  const groups = new Map();
  const nodes = source.map(node => {
    const {skill, name, group, orbit, orbitIndex} = node;
    const {x, y} = tree.groups[group];
    const angle = angleFor(tree.constants.skillsPerOrbit[orbit], orbitIndex);
    const radius = scale * tree.constants.orbitRadii[orbit];
    const branch = branches.get(skill);
    if (!groups.has(group)) {
      groups.set(group, {id:group, branch, x:round(500 + scale*x), y:round(500 + scale*y), radius:0});
    }
    const center = groups.get(group);
    center.radius = Math.max(center.radius, round(radius));
    const kind = kindOf(node);
    const fields = kind === 'start' || node.isJewelSocket ? {} : translatePassive(node);
    return {
      pobId:skill, pobName:name, kind, branch, group, orbit, orbitIndex,
      orbitRadius:round(radius), x:round(500 + scale*x + Math.sin(angle)*radius),
      y:round(500 + scale*y - Math.cos(angle)*radius), connections:connections.get(skill),
      ...(node.isJewelSocket && {isJewelSocket:true}), ...fields
    };
  });
  return {nodes, groups:[...groups.values()]};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const {nodes, groups} = buildTree(readTree());
  const rows = values => values.map(value => JSON.stringify(value)).join(',\n');
  const snapshot = `// PoB 3.29 standard tree. Regenerate with node tools/import-pob-tree.mjs.\n` +
    `export const POB_GROUPS = [\n${rows(groups)}\n];\n` +
    `export const POB_NODES = [\n${rows(nodes)}\n];\n`;
  const output = new URL('../src/data/pob-tree-data.mjs', import.meta.url);
  if (process.argv.includes('--check')) {
    if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== snapshot) {
      throw new Error('Run node tools/import-pob-tree.mjs to refresh the PoB tree.');
    }
  } else {
    writeFileSync(output, snapshot);
  }
  const edges = nodes.reduce((count, n) => count + n.connections.length, 0) / 2;
  console.log(`${nodes.length} passives in ${groups.length} groups, ${edges} connections`);
}
