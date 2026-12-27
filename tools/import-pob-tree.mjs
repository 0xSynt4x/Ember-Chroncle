import {readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {translatePassive} from './pob-passives.mjs';
import {applyPassiveLineEffects} from '../src/game/passive-line-effects.mjs';

// The vendored PoB tree next to this repo (Ember-Chroncle/vendor);
// the old ../PathOfBuilding-dev path does not exist in this workspace.
// Tree/mastery data is pinned to 3.19 (user decision 2026-12-28): the main
// tree, keystones and masteries all come from TreeData/3_19/tree.lua.
const treePath = new URL('../../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19/tree.lua', import.meta.url);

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
      if (line === '') continue;
      // 3.19 sprites use float keys ([0.1246]= {...}); later trees do not.
      const field = keyed && line.match(/^\[("[^"]+"|-?[0-9.]+)\]= (.*)$/);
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
    // Bake the passive-line fold into the generated data so POB_NODES
    // carries the same stats/conditions the runtime settles (the runtime
    // fold in talent-tree.mjs then only sees Doomsday/Overprepared).
    const fields = kind === 'start' || node.isJewelSocket ? {}
      : applyPassiveLineEffects(translatePassive(node));
    return {
      pobId:skill, pobName:name, kind, branch, group, orbit, orbitIndex,
      orbitRadius:round(radius), x:round(500 + scale*x + Math.sin(angle)*radius),
      y:round(500 + scale*y - Math.cos(angle)*radius), connections:connections.get(skill),
      ...(node.isJewelSocket && {isJewelSocket:true}), ...fields
    };
  });
  return {nodes, groups:[...groups.values()]};
}

// --- Masteries (3.19) -------------------------------------------------------
// Every mastery node in the 3.19 tree carries its type's full effect list
// (masteryEffects) and sits in the notable cluster (group) it belongs to, so
// both the type catalogue and the cluster -> type mapping come straight from
// the source; no theme heuristic. The 38 group-less mastery placeholders are
// cluster-jewel types and are not main-tree masteries.
// An effect is selectable only when every line settles into flat engine stats
// (stats present, no conditions/unsupported): the engine merges masteryStats
// flat, so condition-scoped effects stay listed but unselectable, marked
// 未结算, until the engine consumes mastery conditions. Effects whose
// translation is annotated as having no actual effect yet (scoped-range
// conversion coefficient not decided) likewise stay unselectable with the
// annotation kept.
const masteryTypeNames = {
  'Accuracy Mastery':'命中专精', 'Armour Mastery':'护甲专精',
  'Armour and Energy Shield Mastery':'护甲与能量护盾专精',
  'Armour and Evasion Mastery':'护甲与闪避专精', 'Attack Mastery':'攻击专精',
  'Attributes Mastery':'属性专精', 'Axe Mastery':'斧专精',
  'Bleeding Mastery':'流血专精', 'Blind Mastery':'致盲专精',
  'Block Mastery':'格挡专精', 'Bow Mastery':'弓专精',
  'Brand Mastery':'烙印专精', 'Caster Mastery':'施法专精',
  'Chaos Mastery':'混沌专精', 'Charge Mastery':'充能球专精',
  'Claw Mastery':'爪专精', 'Cold Mastery':'冰霜专精',
  'Critical Mastery':'暴击专精', 'Curse Mastery':'诅咒专精',
  'Dagger Mastery':'匕首专精', 'Damage Over Time Mastery':'持续伤害专精',
  'Dual Wielding Mastery':'双持专精', 'Duration Mastery':'持续时间专精',
  'Elemental Mastery':'元素专精', 'Energy Shield Mastery':'能量护盾专精',
  'Evasion Mastery':'闪避专精',
  'Evasion and Energy Shield Mastery':'闪避与能量护盾专精',
  'Fire Mastery':'火焰专精', 'Flask Mastery':'药剂专精',
  'Fortify Mastery':'护体专精', 'Impale Mastery':'穿刺专精',
  'Leech Mastery':'偷取专精', 'Life Mastery':'生命专精',
  'Lightning Mastery':'闪电专精', 'Link Mastery':'连接专精',
  'Mace Mastery':'锤专精', 'Mana Mastery':'魔力专精',
  'Mark Mastery':'印记专精', 'Mine Mastery':'地雷专精',
  'Minion Defence Mastery':'召唤物防御专精',
  'Minion Offence Mastery':'召唤物进攻专精', 'Physical Mastery':'物理专精',
  'Poison Mastery':'中毒专精', 'Projectile Mastery':'投射物专精',
  'Reservation Mastery':'保留专精',
  'Resistance and Ailment Protection Mastery':'抗性与异常防护专精',
  'Shield Mastery':'盾牌专精', 'Spell Suppression Mastery':'法术压制专精',
  'Staff Mastery':'长杖专精', 'Sword Mastery':'剑专精',
  'Totem Mastery':'图腾专精', 'Trap Mastery':'陷阱专精',
  'Two Hand Mastery':'双手武器专精', 'Wand Mastery':'魔杖专精',
  'Warcry Mastery':'战吼专精',
};
// Effects the line translators do not cover but whose exact flat engine
// channel already exists (verified consumed by the engine). Keyed by PoB
// effect id; anything not listed here and not translated stays unselectable.
const masteryOverrides = {
  5356:{stats:{strengthPct:.05,dexterityPct:.05,intelligencePct:.05},text:'力量、敏捷、智慧 +5%'},
  37:{stats:{physToFire:.4},text:'40% 物理伤害转化为火焰伤害'},
  13267:{stats:{physToCold:.4},text:'40% 物理伤害转化为冰霜伤害'},
  53046:{stats:{physToLightning:.4},text:'40% 物理伤害转化为闪电伤害'},
  65015:{stats:{physToChaos:.4},text:'40% 物理伤害转化为混沌伤害'},
  9088:{stats:{onslaughtEffectPct:.4},text:'猛攻效果 +40%'},
  62897:{stats:{poisonFaster:.2},text:'中毒伤害生效加快 20%'},
  57179:{stats:{offeringEffectPct:.2},text:'祭品效果 +20%'},
  64381:{stats:{hpPct:.1,lifeRecoveryRatePct:-.1},text:'最大生命 +10%，生命回复率 -10%'},
  6216:{stats:{fireDotMultiplier:.2,fireResistance:-.3},text:'火焰持续伤害加成 +20%，火焰抗性 -30%'},
  32255:{stats:{impaleChance:.2},text:'击中时 20% 几率穿刺敌人'},
};
const masteryTypeId = pobName => pobName.replace(/ Mastery$/, '')
  .split(/[^A-Za-z]+/).filter(Boolean)
  .map((word, i) => i ? word[0].toUpperCase() + word.slice(1) : word[0].toLowerCase() + word.slice(1))
  .join('');

export function buildMasteries(tree) {
  const masteryNodes = Object.values(tree.nodes)
    .filter(node => node.isMastery && node.masteryEffects && node.group);
  const types = new Map();
  for (const node of masteryNodes) {
    if (!types.has(node.name)) types.set(node.name, new Map());
    for (const {effect, stats} of node.masteryEffects)
      types.get(node.name).set(effect, stats);
  }
  const MASTERY_TYPES = {};
  for (const [pobName, effects] of [...types].sort(([a], [b]) => a.localeCompare(b))) {
    const name = masteryTypeNames[pobName];
    if (!name) throw new Error(`Mastery type missing Chinese name: ${pobName}`);
    MASTERY_TYPES[masteryTypeId(pobName)] = {
      name, pobName,
      effects:[...effects].map(([effect, sourceLines]) => {
        const lines = sourceLines.flatMap(line => line.split('\n'));
        const override = masteryOverrides[effect];
        if (override) return {effect, lines, stats:override.stats, text:override.text};
        const translated = applyPassiveLineEffects(
          translatePassive({name:pobName, stats:lines}));
        const description = translated.description === '仅供路径连接。'
          ? lines.join('；') : translated.description;
        const noEffectYet = /暂无实际效果|无额外效果|未拍板/.test(description);
        const selectable = !noEffectYet && !translated.unsupported?.length &&
          !translated.conditions?.length &&
          translated.stats && Object.keys(translated.stats).length > 0;
        const entry = {effect, lines, text:selectable ? description : `${description}（未结算）`};
        if (selectable) entry.stats = translated.stats;
        if (translated.conditions?.length) entry.conditions = translated.conditions;
        if (translated.unsupported?.length) entry.unsupported = translated.unsupported;
        else if (!selectable && !translated.conditions?.length) entry.unsupported = lines;
        return entry;
      }),
    };
  }
  const MASTERY_CLUSTERS = masteryNodes
    .map(node => ({group:node.group, pobId:node.skill, type:masteryTypeId(node.name)}))
    .sort((a, b) => a.group - b.group);
  return {MASTERY_TYPES, MASTERY_CLUSTERS};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tree = readTree();
  const {nodes, groups} = buildTree(tree);
  const rows = values => values.map(value => JSON.stringify(value)).join(',\n');
  const snapshot = `// PoB 3.19 standard tree. Regenerate with node tools/import-pob-tree.mjs.\n` +
    `export const POB_GROUPS = [\n${rows(groups)}\n];\n` +
    `export const POB_NODES = [\n${rows(nodes)}\n];\n`;
  const {MASTERY_TYPES, MASTERY_CLUSTERS} = buildMasteries(tree);
  const masterySnapshot =
    `// PoB 3.19 masteries. Regenerate with node tools/import-pob-tree.mjs.\n` +
    `// Types/effects and the cluster (group) -> type mapping are extracted from\n` +
    `// TreeData/3_19/tree.lua mastery nodes. An effect carries \`stats\` only\n` +
    `// where every line settles into flat engine stats; effects without\n` +
    `// \`stats\` are listed with their original lines, marked 未结算, and are\n` +
    `// not selectable (no fake equivalence).\n` +
    `export const MASTERY_TYPES = ${JSON.stringify(MASTERY_TYPES)};\n` +
    `export const MASTERY_CLUSTERS = [\n${rows(MASTERY_CLUSTERS)}\n];\n`;
  const outputs = [
    [new URL('../src/data/pob-tree-data.mjs', import.meta.url), snapshot],
    [new URL('../src/data/pob-mastery-data.mjs', import.meta.url), masterySnapshot],
  ];
  if (process.argv.includes('--check')) {
    for (const [output, content] of outputs) {
      if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== content) {
        throw new Error('Run node tools/import-pob-tree.mjs to refresh the PoB tree.');
      }
    }
  } else {
    for (const [output, content] of outputs) writeFileSync(output, content);
  }
  const edges = nodes.reduce((count, n) => count + n.connections.length, 0) / 2;
  const effects = Object.values(MASTERY_TYPES).flatMap(type => type.effects);
  console.log(`${nodes.length} passives in ${groups.length} groups, ${edges} connections`);
  console.log(`${Object.keys(MASTERY_TYPES).length} mastery types, ${effects.length} effects ` +
    `(${effects.filter(e => e.stats).length} selectable), ${MASTERY_CLUSTERS.length} mastery clusters`);
}
