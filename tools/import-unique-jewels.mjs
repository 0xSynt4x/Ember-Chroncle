// Regenerates src/data/unique-jewel-data.mjs from the PoB vendor snapshot
// (../vendor/PathOfBuilding-v2.67.2, override with POB_VENDOR env):
//   src/Data/Uniques/jewel.lua            - fixed unique jewels
//   src/Data/Uniques/Special/WatchersEye.lua - Watcher's Eye aura mod pool
// Scope (B9 + B11 batches, user decisions 2026-12-26/27): modern variants
// only; normal/prismatic/abyss unique jewels including radius, threshold,
// timeless (6) and Historic abyss eyes (5), plus Watcher's Eye. Excluded,
// by design, and reported at the end of the run:
//   - trap/mine jewels: trap and mine gems are discarded (user decision),
//     they neither drop nor exist in the data. Coated Shrapnel is in this
//     class (its mods only affect traps and mines).
//   - cluster uniques: Voices/Megalomaniac already exist; the seven
//     keystone small clusters are tabled in src/game/jewels.mjs.
// Radius defs carry `radius` ('small'|'medium'|'large' or a Thread of
// Hope ring 'ring-small'..'ring-massive'); settlement lives in
// src/game/radius-jewels.mjs. Timeless/Historic defs carry `faction`,
// `conquerors` and `seedRange`; the instance stores the seed in `values`
// and the chosen conqueror in `conqueror` (Militant Faith also stores two
// devotion line indices in `devotion`). Their node replacement is a
// documented simulation (user decision), not the original seed algorithm.
// Watcher's Eye pool excludes SublimeVision*/SummonArbalist* entries (other
// items sharing the file) and Pride mods (the game has no Pride gem).
import {readFileSync, writeFileSync} from 'node:fs';

const vendor = process.env.POB_VENDOR
  || new URL('../../vendor/PathOfBuilding-v2.67.2', import.meta.url).pathname;
const read = path => readFileSync(`${vendor}/${path}`, 'utf8');

const BASE_KIND = {
  'Crimson Jewel': ['normal', 'crimson'],
  'Viridian Jewel': ['normal', 'viridian'],
  'Cobalt Jewel': ['normal', 'cobalt'],
  'Prismatic Jewel': ['normal', 'prismatic'],
  'Timeless Jewel': ['normal', 'timeless'],
  'Murderous Eye Jewel': ['abyss', 'murderous'],
  'Searching Eye Jewel': ['abyss', 'searching'],
  'Hypnotic Eye Jewel': ['abyss', 'hypnotic'],
  'Ghastly Eye Jewel': ['abyss', 'ghastly'],
  'Assembled Eye Jewel': ['abyss', 'assembled'],
};
const TRAP_JEWELS = new Set(['Cheap Construction', 'Replica Cheap Construction',
  'Hair Trigger', 'Unstable Payload', 'Replica Unstable Payload',
  'Coated Shrapnel']);
const TIMELESS_FACTION = {
  'Glorious Vanity': 'vaal', 'Lethal Pride': 'karui',
  'Brutal Restraint': 'maraketh', 'Militant Faith': 'templar',
  'Elegant Hubris': 'eternal', 'Heroic Tragedy': 'kalguur',
  'Festering Vengeance': 'abyss-murderous',
  'Extinguishing Grasp': 'abyss-searching',
  'Baleful Dominion': 'abyss-hypnotic',
  'Destructive Aspiration': 'abyss-ghastly',
  'Reclaimed Malevolence': 'abyss-special',
};
const slug = text => text.toLowerCase().replace(/['’]/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const lua = read('src/Data/Uniques/jewel.lua');
const blocks = [...lua.matchAll(/\[\[\n([\s\S]*?)\n\]\]/g)].map(m => m[1]);
const excluded = {trap: [], cluster: []};
const defs = [];

for (const block of blocks) {
  const lines = block.split('\n');
  const [name, base] = lines;
  const meta = {};
  const variants = [];
  const rawMods = [];
  for (const line of lines.slice(2)) {
    if (line.startsWith('Variant:')) { variants.push(line.slice(8).trim()); continue; }
    const metaMatch = line.match(/^(Source|League|Limited to|Radius|Requires Level|Upgrade|Implicits|Selected Variant|Selected Alt Variant|Selected Alt Variant Two|Has Alt Variant|Has Alt Variant Two|BasePercentile|Drop Level):?\s+(.*)$/);
    if (metaMatch) { meta[metaMatch[1]] = metaMatch[2]; continue; }
    rawMods.push(line);
  }
  if (base.includes('Cluster Jewel')) { excluded.cluster.push(name); continue; }
  if (TRAP_JEWELS.has(name)) { excluded.trap.push(name); continue; }
  const kindBase = BASE_KIND[base];
  if (!kindBase) throw new Error(`unmapped jewel base ${base} (${name})`);
  const [kind, baseId] = kindBase;
  const faction = TIMELESS_FACTION[name];
  const historic = rawMods.includes('Historic');

  // Modern variants: every variant whose label is not a legacy "Pre ..."
  // snapshot is a distinct current form (Grand Spectrum, Split
  // Personality, Lord of Steel, Light of Meaning, Thread of Hope rings);
  // otherwise the last variant is current. Timeless conquerors and Might
  // and Influence weapon forms are instance choices, not separate defs.
  let current = variants.map((label, i) => [label, i + 1])
    .filter(([label]) => !/^Pre /.test(label) && !/\(Pre /.test(label));
  if (!current.length && variants.length) current = [[variants.at(-1), variants.length]];
  if (!variants.length) current = [[null, null]];
  if (faction || name === 'Might and Influence') current = [[null, null]];

  for (const [variantLabel, variantIndex] of current) {
    const mods = [];
    let corrupted = false;
    const tags = [];
    for (const raw of rawMods) {
      let line = raw;
      const tag = line.match(/^\{variant:([\d,]+)\}(.*)$/);
      if (tag) {
        const wanted = tag[1].split(',').map(Number);
        if (faction) {
          // Conqueror seed lines collapse into one {conqueror} template;
          // Militant Faith devotion lines are collected separately below.
          if (/per 10 Devotion/.test(tag[2])) continue;
          if (mods.some(mod => mod.includes('{conqueror}'))) continue;
          line = tag[2].replace(/ (?:in the name of|under|of|to commemorate|converted by High Templar|thrall of|sustain) \w+$/,
            match => `${match.slice(0, match.lastIndexOf(' '))} {conqueror}`);
        } else if (name === 'Might and Influence') {
          if (wanted.includes(1)) continue; // legacy form
          line = tag[2];
          if (mods.includes(line)) continue;
        } else {
          if (variantIndex === null || !wanted.includes(variantIndex)) continue;
          line = tag[2];
        }
      }
      if (faction && /(?:thrall of|sustain) \w+$/.test(line))
        line = line.replace(/\w+$/, '{conqueror}');
      if (line === 'Corrupted') { corrupted = true; continue; }
      if (['Primordial', 'Survival', 'Historic', 'Passage'].includes(line)) {
        tags.push(line.toLowerCase()); continue;
      }
      if (/^(Has Alt Variant|Item Level):/.test(line)) continue;
      if (/^Requires Level \d+$/.test(line)) continue; // already in meta
      // PoB wraps long mods across lines; rejoin continuations.
      const prev = mods.at(-1);
      const newMod = /^(With |Minions |Passive |Allocated |Grants |Only |Totems |Adds |Gain )/.test(line)
        || (/^\(?\d/.test(line) && !/(?:has a |Enemies for)$/.test(prev));
      if (prev && !newMod && (/^[a-z]/.test(line)
        || /(?: per| to| while| Critical| with| increased| Attack| Strike| for| Raised| Slam| Glacial| Nearby| has a )$/.test(prev)
        || /^(Curses for|Strike if|Converted to|Cold-only)/.test(line))) {
        mods[mods.length - 1] = `${prev} ${line}`;
      } else mods.push(line);
    }
    let limit = null, limitGroup = null;
    if (meta['Limited to']) {
      const m = meta['Limited to'].match(/^(\d+)(?:\s+(\w+))?$/);
      limit = Number(m[1]);
      if (m[2]) limitGroup = m[2].toLowerCase();
    }
    if (name === 'Grand Spectrum') limitGroup = 'grand-spectrum';
    if (name === 'Split Personality') limitGroup = 'split-personality';
    if (name === 'Combat Focus') limitGroup = 'combat-focus';
    if (historic) limitGroup = 'historic';
    const multi = current.length > 1;
    const variantName = variantLabel?.replace(/^Current - /, '').replace(/ \(Current\)$/, '');
    // Combat Focus exists in three colours under one name; suffix the base
    // so ids stay unique (the limit group caps the total at 2).
    const idSuffix = name === 'Combat Focus' ? `-${baseId}`
      : multi ? `-${slug(variantName)}` : '';
    let radius = meta.Radius?.toLowerCase();
    if (radius === 'variable')
      radius = `ring-${slug(variantName).replace(/-ring.*$/, '')}`;
    if (faction && !radius) radius = 'large'; // Historic eyes: simulation radius
    const def = {
      id: slug(name) + idSuffix,
      name, kind, base: baseId,
      ...(variantLabel && multi ? {variant: variantName} : {}),
      ...(radius ? {radius} : {}),
      ...(limit ? {limit, ...(limitGroup ? {limitGroup} : {})} : {}),
      ...(meta['Requires Level'] ? {requiresLevel: Number(meta['Requires Level'])} : {}),
      ...(corrupted ? {corrupted: true} : {}),
      ...(tags.length ? {tags} : {}),
      lines: mods,
    };
    if (faction) {
      def.faction = faction;
      const seedLine = mods.find(mod => /\(\d+-\d+\)/.test(mod));
      const seedRange = seedLine.match(/\((\d+)-(\d+)\)/);
      def.seedRange = [Number(seedRange[1]), Number(seedRange[2])];
      if (base === 'Timeless Jewel') {
        // Variant labels are "Conqueror (Keystone)"; legacy conquerors
        // carry a "(Pre ...)" suffix and are not modern forms.
        def.conquerors = variants
          .filter(label => !/\(Pre /.test(label))
          .map(label => label.replace(/ \(.*$/, ''));
        def.keystones = variants
          .filter(label => !/\(Pre /.test(label))
          .map(label => label.match(/\(([^)]+)\)/)?.[1]);
        if (name === 'Militant Faith') {
          def.conquerors = def.conquerors.slice(0, 3);
          def.keystones = def.keystones.slice(0, 3);
          def.devotionLines = rawMods
            .map(raw => raw.match(/^\{variant:\d+\}(.*per 10 Devotion)$/)?.[1])
            .filter(Boolean)
            // The legacy "Skill Cost" line (pre-3.29 reduced-cost form)
            // is superseded by the modern efficiency line.
            .filter(line => !/reduced Mana Cost/.test(line))
            // No channel for curse duration on you / flat minion accuracy.
            .filter(line => !/Duration of Curses on you|Minions have \+60 to Accuracy/.test(line));
        }
      } else {
        // Historic eyes have one fixed conqueror named in the seed line.
        def.conquerors = [seedLine.match(/\{conqueror\}/)
          ? rawMods.join(' ').match(/(?:thrall of|sustain) (\w+)/)[1]
          : name];
        def.keystones = [null];
      }
    }
    defs.push(def);
  }
}

// --- Watcher's Eye aura mod pool ---
const watcherLua = read('src/Data/Uniques/Special/WatchersEye.lua');
const AURA_BY_PREFIX = [
  ['PurityOfElements', 'Purity of Elements'], ['PurityOfFire', 'Purity of Fire'],
  ['PurityOfIce', 'Purity of Ice'], ['PurityOfLightning', 'Purity of Lightning'],
  ['Determination', 'Determination'], ['Discipline', 'Discipline'],
  ['Malevolence', 'Malevolence'], ['Precision', 'Precision'],
  ['Zealotry', 'Zealotry'], ['Vitality', 'Vitality'], ['Clarity', 'Clarity'],
  ['Hatred', 'Hatred'], ['Anger', 'Anger'], ['Wrath', 'Wrath'],
  ['Grace', 'Grace'], ['Haste', 'Haste'],
];
const watcherMods = [];
for (const m of watcherLua.matchAll(/\["([^"]+)"\] = \{ affix = "", ((?:"[^"]*",? ?)+)statOrder/g)) {
  const [, id, lineText] = m;
  if (/^(SublimeVision|SummonArbalist|Pride)/.test(id)) continue;
  const modLines = [...lineText.matchAll(/"([^"]*)"/g)].map(x => x[1]);
  const aura = AURA_BY_PREFIX.find(([prefix]) => id.startsWith(prefix))?.[1];
  if (!aura) throw new Error(`Watcher's Eye mod ${id} has no aura mapping`);
  // The pool file carries legacy duplicates with identical modern text
  // (Malevolence DoT multiplier x3, Zealotry ES leech rate x2); the game
  // pool has each once.
  const text = modLines.join(' ');
  if (watcherMods.some(mod => mod.lines[0] === text)) continue;
  watcherMods.push({id, aura, lines: [text]});
}

const header = `// Generated by tools/import-unique-jewels.mjs from PoB vendor
// PathOfBuilding-v2.67.2 (Data/Uniques/jewel.lua +
// Data/Uniques/Special/WatchersEye.lua). Do not edit by hand.
// Modern variants only, including radius/threshold/timeless jewels and
// the five Historic abyss eyes (B11). Trap/mine jewels are excluded by
// user decision (no trap/mine system).
// A jewel instance references a def by \`unique\` id and stores rolled
// values flat across the def lines' (min-max) ranges, in order.
// Timeless/Historic instances also store \`conqueror\` (and Militant Faith
// two \`devotion\` line indices); their seed is values[0].
`;
const body = `export const UNIQUE_JEWEL_DEFS = ${JSON.stringify(defs, null, 1)};

export const WATCHER_EYE_MODS = ${JSON.stringify(watcherMods, null, 1)};

const defById = new Map(UNIQUE_JEWEL_DEFS.map(def => [def.id, def]));
export function uniqueJewelDef(id) { return defById.get(id); }

// How many jewels of this def (or its limit group) are currently socketed,
// tree/cluster sockets plus equipped-or-stored gear abyssal sockets.
// Limited-to is a socketing restriction in the original; drops are free.
export function socketedUniqueJewelCount(s, def) {
  if (!def) return 0;
  const bag = new Map((s?.jewelBag ?? []).map(jewel => [jewel.id, jewel]));
  const matches = jewel => {
    if (jewel?.rarity !== 'unique' || !jewel.unique) return false;
    if (def.limitGroup) return defById.get(jewel.unique)?.limitGroup === def.limitGroup;
    return jewel.unique === def.id;
  };
  let count = 0;
  for (const id of Object.values(s?.jewels ?? {})) if (matches(bag.get(id))) count++;
  const items = [...Object.values(s?.equipment ?? {}),
    ...(s?.inventory ?? []), ...(s?.stash ?? [])].filter(Boolean);
  for (const item of items)
    for (const id of item.abyssJewels ?? []) if (id && matches(bag.get(id))) count++;
  return count;
}
`;
writeFileSync(new URL('../src/data/unique-jewel-data.mjs', import.meta.url), header + body);
console.log(`unique jewel defs: ${defs.length} `
  + `(normal ${defs.filter(d => d.kind === 'normal').length}, `
  + `abyss ${defs.filter(d => d.kind === 'abyss').length}, `
  + `radius ${defs.filter(d => d.radius).length}, `
  + `timeless/historic ${defs.filter(d => d.faction).length})`);
console.log(`watcher eye mods: ${watcherMods.length}, auras: `
  + [...new Set(watcherMods.map(m => m.aura))].join(', '));
for (const [key, list] of Object.entries(excluded))
  console.log(`excluded ${key}: ${list.length} ${list.join(', ')}`);
