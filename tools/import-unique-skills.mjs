// Regenerates src/data/unique-skill-data.mjs from the PoB vendor
// snapshot (../vendor/PathOfBuilding-v2.67.2, override with POB_VENDOR):
//   node tools/import-unique-skills.mjs
// Granted/triggered unique-item skills live in Skills/other.lua (plus
// Call of Steel in act_dex.lua); they have no gem catalog rows, so the
// unique-skill runtime reads their level rows from here.
import {readFileSync, writeFileSync} from 'node:fs';

const vendor = process.env.POB_VENDOR
  || new URL('../../vendor/PathOfBuilding-v2.67.2', import.meta.url).pathname;

// Display name -> PoB effect id for every granted/triggered skill the
// unique pool references (audit categories granted/trigger plus the
// same lines filed under other categories).
export const UNIQUE_SKILL_EFFECTS = {
  'Thirst for Blood': 'ThirstForBlood',
  'Envy': 'Envy',
  'Blood Sacrament': 'BloodSacramentUnique',
  "Queen's Demand": 'QueensDemand',
  'Icestorm': 'Icestorm',
  'Brandsurge': 'Brandsurge',
  'Savage Barnacle': 'BarnacleSnap',
  'Call of Steel': 'CallOfSteel',
  'Death Wish': 'DeathWish',
  'Aspect of the Cat': 'AspectOfTheCat',
  'Aspect of the Crab': 'AspectOfTheCrab',
  'Aspect of the Spider': 'AspectOfTheSpider',
  'Aspect of the Avian': 'AspectOfTheAvian',
  'Unhinge': 'Unhinge',
  'Summon Bestial Ursa': 'SummonBeastialUrsa',
  "Summon Doedre's Effigy": 'SummonDoedresEffigy',
  'Blood Offering': 'BloodOffering',
  "Doryani's Touch": 'DoryanisTouch',
  'Will of the Lords': 'BreachHandTrap',
  'Embrace Madness': 'EmbraceMadness',
  'Approaching Flames': 'ApproachingFlames',
  'Ravenous': 'Ravenous',
  'Caustic Retribution': 'BitingBraidNova',
  'Blazing Glare': 'SolartwineBlindingNova',
  'Herald of the Hive': 'HeraldOfTheBreach',
  'Gluttony of Elements': 'GluttonyOfElements',
  'Penance Mark': 'PenanceMark',
  'Pacify': 'Pacify',
  'Affliction': 'Affliction',
  'Summon Harbinger of the Arcane': 'SummonHarbingerOfTheArcane',
  'Summon Greater Harbinger of the Arcane': 'SummonHarbingerOfTheArcaneUber',
  'Summon Harbinger of Brutality': 'SummonHarbingerOfBrutality',
  'Summon Greater Harbinger of Brutality': 'SummonHarbingerOfBrutalityUber',
  'Summon Harbinger of Focus': 'SummonHarbingerOfFocus',
  'Summon Greater Harbinger of Focus': 'SummonHarbingerOfFocusUber',
  'Summon Harbinger of Directions': 'SummonHarbingerOfDirections',
  'Summon Greater Harbinger of Directions': 'SummonHarbingerOfDirectionsUber',
  'Summon Harbinger of Storms': 'SummonHarbingerOfStorms',
  'Summon Greater Harbinger of Storms': 'SummonHarbingerOfStormsUber',
  'Summon Harbinger of Time': 'SummonHarbingerOfTime',
  'Summon Greater Harbinger of Time': 'SummonHarbingerOfTimeUber',
  'Summon Shaper Memory': 'SummonShaperApparition',
  "Shaper's Devastation": 'ShaperApparitionTeleportSlam',
  'Starfall': 'TriggeredStarfall',
  'Gore Shockwave': 'GoreShockwave',
  'Bone Nova': 'BoneNova',
  'Icicle Burst': 'IcicleBurst',
  'Elemental Warding': 'ElementalWarding',
  "Tawhoa's Chosen": 'SummonMirageChieftain',
  'Storm Cascade': 'StormCascadeTriggered',
  'Reflection': 'UniqueMirageWarriors',
  'Manifest Dancing Dervishes': 'ManifestDancingDervishes',
  'Tears of Rot': 'AnimosityUniqueSkill',
  'Cinders': 'ResentmentUniqueSkill',
  'Ceaseless Flesh': 'CeaselessFleshUnique',
  'Unseen Strike': 'UnseenStrike',
  'Elemental Aegis': 'ElementalAegis',
  'Physical Aegis': 'PhysicalAegis',
  'Cold Aegis': 'ColdAegis',
  'Fire Aegis': 'FireAegis',
  'Lightning Aegis': 'LightningAegis',
  'Shield Shatter': 'ShieldShatter',
  'Commandment of Inferno': 'UniqueEnchantmentOfInfernoOnCrit',
  'Twister': 'Twister',
  'Void Gaze': 'VoidGaze',
  'Shock Ground': 'TriggeredShockedGround',
  'Spirit Burst': 'SpiritBurst',
  'Create Lesser Shrine': 'TriggeredSummonLesserShrine',
  'Death Aura': 'DeathAura',
  'Contaminate': 'CreateFungalGroundOnKill',
  'Shade Form': 'ShadeForm',
  'Summon Void Spawn': 'SummonVoidSpawn',
  "Abberath's Fury": 'RepeatingShockwave',
  'Stalking Pustule': 'StalkingPustule',
  'Corpse Walk': 'CorpseWalk',
  'Death Walk': 'DeathWalk',
  'Lightning Bolt': 'LightningBolt',
  'Consecrate': 'TriggeredConsecrate',
  'Summon Spectral Wolf': 'SummonSpectralWolf',
  'Molten Burst': 'TriggeredMoltenStrike',
  'Raise Spiders': 'RaiseSpiders',
  'Explosive Toad': 'BloodShrineUniqueTriggeredExplodingToad',
  'Summon Spirit of Akoya': 'TriggerSummonedAncestorAkoya',
  'Flames of Judgement': 'AtziriUniqueStaffFlameblast',
  'Storm of Judgement': 'AtziriUniqueStaffStormCall',
  "Animate Guardian's Weapon": 'AnimateGuardiansWeapon',
  'Crab Totem': 'SupportCrabTotem',
  Blight: 'Blight', 'Scorching Ray': 'ScorchingRay', Smite: 'Smite',
  Snipe: 'Snipe', 'Wintertide Brand': 'WintertideBrand',
  'Enduring Cry': 'EnduringCry', Frostbite: 'Frostbite',
  'Summon Stone Golem': 'SummonStoneGolem',

  'Animate Weapon': 'AnimateWeapon', "Assassin's Mark": 'AssassinsMark',
  'Intimidating Cry': 'IntimidatingCry', 'Rain of Arrows': 'RainOfArrows',
  'Toxic Rain': 'ToxicRain', 'Summon Raging Spirit': 'SummonRagingSpirit',

};

function blockAt(src, start) {
  let depth = 1, i = start;
  while (depth > 0) {
    const c = src[i];
    if (c === '"') {
      i++;
      while (src[i] !== '"') { if (src[i] === '\\') i++; i++; }
    } else if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return src.slice(start, i - 1);
}

const blocks = new Map();
for (const file of ['other.lua', 'act_dex.lua', 'act_int.lua', 'act_str.lua', 'minion.lua']) {
  const src = readFileSync(`${vendor}/src/Data/Skills/${file}`, 'utf8');
  for (const m of src.matchAll(/^skills\["([^"]+)"\] = \{/gm)) {
    if (!blocks.has(m[1])) blocks.set(m[1], {file, body: blockAt(src, m.index + m[0].length)});
  }
}

const field = (body, name) => body.match(new RegExp(`^\\t${name} = (.+),$`, 'm'))?.[1];
const sub = (body, name) => {
  const m = body.match(new RegExp(`^\\t${name} = \\{`, 'm'));
  return m ? blockAt(body, m.index + m[0].length) : null;
};
const num = value => value === undefined ? undefined : Number(value);

function parseLevel(row) {
  const out = {values: []};
  // Positional numbers come first, before any key = value pair.
  const head = row.split(/\b\w+ =/)[0];
  out.values = [...head.matchAll(/-?[\d.]+/g)].map(m => Number(m[0]));
  for (const key of ['cooldown', 'critChance', 'baseMultiplier',
      'damageEffectiveness', 'attackSpeedMultiplier', 'levelRequirement',
      'manaReservationPercent', 'lifeReservationPercent', 'storedUses',
      'manaMultiplier']) {
    const value = row.match(new RegExp(`\\b${key} = (-?[\\d.]+)`))?.[1];
    if (value !== undefined) out[key] = Number(value);
  }
  const cost = row.match(/cost = \{([^}]*)\}/)?.[1];
  if (cost) {
    out.cost = {};
    for (const m of cost.matchAll(/(\w+) = ([\d.]+)/g)) out.cost[m[1]] = Number(m[2]);
  }
  return out;
}

const skills = {};
for (const [name, effect] of Object.entries(UNIQUE_SKILL_EFFECTS)) {
  const entry = blocks.get(effect);
  if (!entry) throw Error(`missing PoB skill ${effect} (${name})`);
  const {file, body} = entry;
  const levels = {};
  const levelBlock = sub(body, 'levels');
  if (levelBlock) {
    for (const m of levelBlock.matchAll(/\[(\d+)\] = \{/g)) {
      levels[m[1]] = parseLevel(blockAt(levelBlock, m.index + m[0].length));
    }
  }
  const constBlock = sub(body, 'constantStats');
  const statBlock = sub(body, 'stats');
  skills[effect] = {
    name, file,
    description: field(body, 'description') ? JSON.parse(field(body, 'description')) : null,
    castTime: num(field(body, 'castTime')),
    baseEffectiveness: num(field(body, 'baseEffectiveness')),
    incrementalEffectiveness: num(field(body, 'incrementalEffectiveness')),
    types: [...body.split('statDescriptionScope')[0].matchAll(/\[SkillType\.(\w+)\]/g)]
      .map(m => m[1]),
    constantStats: Object.fromEntries(
      [...(constBlock ?? '').matchAll(/\{ "([^"]+)", (-?[\d.]+) \}/g)]
        .map(m => [m[1], Number(m[2])])),
    stats: [...(statBlock ?? '').matchAll(/"([^"]+)"/g)].map(m => m[1]),
    levels,
  };
}

const header = `// GENERATED by tools/import-unique-skills.mjs from PoB vendor v2.67.2
// (Skills/other.lua et al). Granted/triggered unique-item skill rows;
// do not edit by hand. Item/skill data (c) Grinding Gear Games.
`;
writeFileSync(new URL('../src/data/unique-skill-data.mjs', import.meta.url),
  header + 'export const UNIQUE_SKILL_DATA = ' +
  JSON.stringify(skills, null, 1) + ';\n');
console.log(`wrote ${Object.keys(skills).length} unique skills`);
