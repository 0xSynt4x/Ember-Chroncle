// Regenerates src/data/unique-flask-data.mjs from the PoB vendor snapshot
// (../vendor/PathOfBuilding-v2.67.2, override with POB_VENDOR env):
//   src/Data/Uniques/flask.lua    - unique flasks (modern variants only)
//   src/Data/Uniques/tincture.lua - unique tinctures
// Scope (B10 batch, user decisions 2026-12-26/27): modern variants only;
// Rotgut is excluded because the Quicksilver (movement speed) flask base
// is not implemented by user decision, so it neither drops nor exists in
// the data. Vessel of Vinktar keeps its five modern variants and
// Stormblood its two base variants as separate defs. Cinderswallow Urn
// keeps its three "recover on kill" variants and its ten modern crafted
// (unveil) mods as rollable pools on one def.
import {readFileSync, writeFileSync} from 'node:fs';

const vendor = process.env.POB_VENDOR
  || new URL('../../vendor/PathOfBuilding-v2.67.2', import.meta.url).pathname;
const read = path => readFileSync(`${vendor}/${path}`, 'utf8');

const FLASK_BASE_ID = {
  'Sanctified Life Flask': 'life-sanctified',
  'Greater Mana Flask': 'mana-greater',
  'Sanctified Mana Flask': 'mana-sanctified',
  'Grand Mana Flask': 'mana-grand',
  'Colossal Mana Flask': 'mana-colossal',
  'Large Hybrid Flask': 'hybrid-large',
  'Hallowed Hybrid Flask': 'hybrid-hallowed',
  'Amethyst Flask': 'amethyst',
  'Sulphur Flask': 'sulphur',
  'Diamond Flask': 'diamond',
  'Ruby Flask': 'ruby',
  'Silver Flask': 'silver',
  'Quartz Flask': 'quartz',
  'Granite Flask': 'granite',
  'Stibnite Flask': 'stibnite',
  'Sapphire Flask': 'sapphire',
  'Topaz Flask': 'topaz',
  'Bismuth Flask': 'bismuth',
  'Gold Flask': 'gold',
  'Iron Flask': 'iron',
  'Quicksilver Flask': 'quicksilver',
};
const TINCTURE_BASE_ID = {
  'Oakbranch Tincture': 'oakbranch',
  'Sporebloom Tincture': 'sporebloom',
  'Ironwood Tincture': 'ironwood',
  'Prismatic Tincture': 'prismatic',
  'Ashbark Tincture': 'ashbark',
};
const EXCLUDED = new Set(['Rotgut']);
const slug = text => text.toLowerCase().replace(/['’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function parseBlocks(lua) {
  return [...lua.matchAll(/\[\[\n([\s\S]*?)\n\]\]/g)].map(m => m[1]);
}

// Parse one PoB unique block into modern-variant defs. A block with
// several "Current (...)" variants yields one def per such variant; a
// block with a single Current (or no variants) yields one def.
function parseBlock(block, baseMap) {
  const lines = block.split('\n');
  const [name, baseName] = lines;
  if (EXCLUDED.has(name)) return {excluded: name};
  const baseId = baseMap[baseName];
  if (!baseId) throw Error(`unknown base ${baseName} for ${name}`);
  const variants = [];
  let requiresLevel = 0;
  let implicits = null;
  const rawMods = [];
  for (const line of lines.slice(2)) {
    if (line.startsWith('Variant: ')) variants.push(line.slice(9));
    else if (line.startsWith('LevelReq: ')) requiresLevel = Number(line.slice(10));
    else if (line.startsWith('Requires Level ')) requiresLevel = Number(line.slice(15));
    else if (line.startsWith('Implicits: ')) implicits = Number(line.slice(11));
    else if (/^(League|Source|Upgrade|Has Alt Variant|Selected Variant|Selected Alt Variant):/.test(line)) continue;
    else if (line.trim()) rawMods.push(line);
  }
  // Modern variant indices (1-based): "Current" or "Current (...)".
  let modern = variants.map((v, i) => [v, i + 1])
    .filter(([v]) => v === 'Current' || v.startsWith('Current ('));
  if (!variants.length) modern = [[null, 0]];
  // Cinderswallow Urn uses the alt-variant system instead of Current:
  // variants 16/17/18 are the modern recover-on-kill choices.
  if (name === 'Cinderswallow Urn') modern = [[null, 16]];
  if (!modern.length) throw Error(`no modern variant for ${name}: ${variants}`);
  // Cinderswallow Urn: variants 16/17/18 are the modern recover-on-kill
  // choices and the {crafted} lines are the unveil pool; handled below.
  const cinderswallow = name === 'Cinderswallow Urn';
  const defs = [];
  for (const [variantName, variantIndex] of modern) {
    const defLines = [];
    const craftedLines = [];
    const recoverLines = [];
    for (const raw of rawMods) {
      let line = raw;
      let crafted = false;
      const variantMatch = line.match(/^\{variant:([\d,]+)\}/);
      let applies = true;
      let variantList = null;
      if (variantMatch) {
        variantList = variantMatch[1].split(',').map(Number);
        line = line.slice(variantMatch[0].length);
        applies = variantList.includes(variantIndex);
      }
      if (line.startsWith('{crafted}')) {
        crafted = true;
        line = line.slice('{crafted}'.length);
      }
      if (cinderswallow) {
        // Modern crafted pool: alt variants 2,3,5,6,7,8,9,10,11,12
        // (1 and 4 are Pre 3.26, 13/14/15 are legacy whole-item forms).
        if (crafted) {
          if (variantList?.some(v => [2, 3, 5, 6, 7, 8, 9, 10, 11, 12].includes(v)))
            craftedLines.push(line);
          continue;
        }
        // Lines on exactly one of 16/17/18 are the recover-on-kill
        // choice; lines shared by all modern forms are base lines.
        const modernForms = variantList?.filter(v => [16, 17, 18].includes(v)) || [];
        if (modernForms.length === 1) {
          if (!recoverLines.includes(line)) recoverLines.push(line);
          continue;
        }
        if (variantList && modernForms.length < 3) continue;
        defLines.push(line);
        continue;
      }
      if (!applies) continue;
      if (crafted) craftedLines.push(line);
      else defLines.push(line);
    }
    const variantLabel = variantName?.startsWith('Current (')
      ? variantName.slice(9, -1) : null;
    const def = {
      id: slug(name) + (variantLabel ? '-' + slug(variantLabel) : ''),
      name,
      baseId,
      ...(variantLabel ? {variant: variantLabel} : {}),
      ...(requiresLevel ? {requiresLevel} : {}),
      ...(implicits !== null ? {implicits} : {}),
      lines: defLines,
      ...(recoverLines.length ? {recoverLines} : {}),
      ...(craftedLines.length ? {craftedLines} : {}),
    };
    defs.push(def);
  }
  // Stormblood: two blocks, same name, different bases. Disambiguate ids.
  return {defs};
}

const flaskDefs = [];
const excluded = [];
for (const block of parseBlocks(read('src/Data/Uniques/flask.lua'))) {
  const parsed = parseBlock(block, FLASK_BASE_ID);
  if (parsed.excluded) { excluded.push(parsed.excluded); continue; }
  flaskDefs.push(...parsed.defs);
}
// Duplicate ids (Stormblood sapphire/topaz): suffix with the base id.
const idCounts = new Map();
for (const def of flaskDefs) idCounts.set(def.id, (idCounts.get(def.id) || 0) + 1);
for (const def of flaskDefs)
  if (idCounts.get(def.id) > 1) def.id = `${def.id}-${def.baseId}`;

const tinctureDefs = [];
for (const block of parseBlocks(read('src/Data/Uniques/tincture.lua'))) {
  const parsed = parseBlock(block, TINCTURE_BASE_ID);
  if (parsed.excluded) { excluded.push(parsed.excluded); continue; }
  tinctureDefs.push(...parsed.defs);
}

const out = `// Generated by tools/import-unique-flasks.mjs from PoB vendor
// PathOfBuilding-v2.67.2 (Data/Uniques/flask.lua +
// Data/Uniques/tincture.lua). Do not edit by hand.
// Modern variants only. Rotgut is excluded by user decision (the
// Quicksilver movement-speed flask base is not implemented).
// A flask/tincture instance references a def by \`unique\` id and stores
// rolled values flat across the def lines' (min-max) ranges, in order
// (Cinderswallow Urn appends its rolled recover line, then its rolled
// crafted line). \`implicits\` is the PoB implicit count: 0 on a utility
// flask means the base flask buff is not granted.
export const UNIQUE_FLASK_DEFS = ${JSON.stringify(flaskDefs, null, 1)};
export const UNIQUE_TINCTURE_DEFS = ${JSON.stringify(tinctureDefs, null, 1)};
const flaskById = new Map(UNIQUE_FLASK_DEFS.map(def => [def.id, def]));
const tinctureById = new Map(UNIQUE_TINCTURE_DEFS.map(def => [def.id, def]));
export const uniqueFlaskDef = id => flaskById.get(id);
export const uniqueTinctureDef = id => tinctureById.get(id);
`;
writeFileSync(new URL('../src/data/unique-flask-data.mjs', import.meta.url), out);
console.log(`flask defs ${flaskDefs.length}, tincture defs ${tinctureDefs.length}, excluded ${excluded.join(', ')}`);
for (const def of [...flaskDefs, ...tinctureDefs])
  console.log(def.id, def.baseId, def.requiresLevel || '', def.lines.length,
    def.recoverLines ? `recover${def.recoverLines.length}` : '',
    def.craftedLines ? `crafted${def.craftedLines.length}` : '');
