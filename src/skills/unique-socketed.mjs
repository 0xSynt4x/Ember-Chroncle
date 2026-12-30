// Socketed-gem lines on unique items (and corruption implicits):
// "Socketed Gems are Supported by Level X Y" injects support Y at the
// printed level into every socket group of that item, exactly like an
// affix-granted support (itemSupportGems). Same-name supports keep only
// the highest level (resolvePobSupportLinks dedupes by effect).
// Quality/level/reservation socket lines are parsed here too and applied
// by gem-loadout (quality/level/XP per member) and the reservation
// runtime. Trap/mine supports inject like any other (systems wired
// 2026-12-27). Spatial movement skills stay discarded, but non-spatial
// movement-scoped lines (socketed movement gem levels) settle here.
import {POB_SUPPORT_GEMS} from '../data/pob-support-gem-catalog.mjs';
import {POB_UNIQUE_BY_ID,CORRUPTION_LINES_BY_ID} from '../items/unique-index.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {ONSLAUGHT_SUPPORT_ID} from './restored-319-gems.mjs';

const uniqueById = POB_UNIQUE_BY_ID;
const corruptionById = CORRUPTION_LINES_BY_ID;

// Support display name -> runtime support id (project id when the gem
// has a hand-authored twin, else the PoB catalog id).
export const SUPPORT_ID_BY_NAME = new Map();
for (const gem of POB_SUPPORT_GEMS) {
  SUPPORT_ID_BY_NAME.set(gem.name.toLowerCase(), gem.projectSupportId || gem.id);
}
// Onslaught Support restored from 3.19; absent from the newer catalog
// (Momentum replaced it in 3.21 and stays sealed from acquisition).
SUPPORT_ID_BY_NAME.set('onslaught', ONSLAUGHT_SUPPORT_ID);

// Crab Totem (The Crustacean's Call) is a from-item support with no gem
// catalog row. PoB other.lua SupportCrabTotem level 20: -50% final
// damage, -40% final cast speed (constant), 8s totem duration, 100%
// mana multiplier. Registered as a synthetic definition + level rows so
// the generic support/totem/cost paths consume it; it is not a droppable
// gem (no catalog entry, createGemInstance rejects it).
export const CRAB_TOTEM_ID = 'unique-crab-totem';
SUPPORT_ID_BY_NAME.set('crab totem', CRAB_TOTEM_ID);
// Mirebough prints the singular "Cluster Trap"; the gem is Cluster Traps.
if (SUPPORT_ID_BY_NAME.has('cluster traps'))
  SUPPORT_ID_BY_NAME.set('cluster trap', SUPPORT_ID_BY_NAME.get('cluster traps'));
export const CRAB_TOTEM_DEFINITION = Object.freeze({
  id: CRAB_TOTEM_ID, name: '螃蟹图腾', english: 'Crab Totem',
  description: '被辅助的法术改为由螃蟹图腾施放，伤害降低 50%，施法速度降低 40%。',
  category: 'support', roles: ['support'], tags: ['法术', '图腾'],
  attributeColors: ['red'], unlockLevel: 1, color: '#ef7e87', icon: 'gem',
});
if (!GEM_LEVEL_DATA[CRAB_TOTEM_ID]) {
  const rows = Array.from({length: 40}, () => ({
    statValues: {'support_totem_damage_+%_final': -50},
    levelRequirement: 0,
  }));
  GEM_LEVEL_DATA[CRAB_TOTEM_ID] = {
    effect: 'SupportCrabTotem', source: 'Skills/other.lua',
    tags: ['strength', 'support'], cap: 40, naturalMaxLevel: 20,
    requirements: Array(40).fill(0),
    levelRows: rows,
    sourceLevelRows: rows.map(row => ({
      ...row, sourceFields: {manaMultiplier: 100},
    })),
    qualityStats: {}, constantStats: {
      base_totem_duration: 8000,
      'support_crab_totem_cast_speed_+%_final': -40,
    },
  };
}

const SUPPORT_LINE = /^Socketed (Gems|Spells|Slam Gems|Minion Gems|Curse Gems|Melee Gems) are [Ss]upported by [Ll]evel (\d+) (.+)$/;
const SCOPE_BY_WORD = {
  Gems: 'all', Spells: 'spell', 'Slam Gems': 'slam',
  'Minion Gems': 'minion', 'Curse Gems': 'curse', 'Melee Gems': 'melee',
};

// Rolled value of a line range, e.g. +(5-8)% -> uniqueValues entry.
function rolled(item, index, fallback) {
  const values = item?.uniqueValues?.[index];
  return Number.isFinite(values?.[0]) ? values[0] : fallback;
}

const cache = new WeakMap();
// Parse every socketed-gem line of an item. Returns null for items with
// none. Cached per item object; uniqueValues are part of the item, and
// rerolls replace the array, so key the cache on it too.
export function itemSocketedLines(item) {
  if (!item || typeof item !== 'object') return null;
  const hit = cache.get(item);
  if (hit && hit.values === item.uniqueValues &&
      hit.corruption === item.corruptionMods) return hit.result;
  const result = parseItemSocketedLines(item);
  cache.set(item, {values: item.uniqueValues,
    corruption: item.corruptionMods, result});
  return result;
}

function parseItemSocketedLines(item) {
  const out = {
    supports: [], quality: [], levelMods: [],
    reservationEfficiency: 0, curseReservationEfficiency: 0,
    reservationLife: false, noReservation: false, manaCostLess: 0,
    extraProjectiles: 0, circleProjectiles: false, meleeAreaPct: 0,
    vaalPactAllRed: false, elementalEquilibrium: false,
    secretsOfSuffering: false, supportAlsoMainHand: false,
    supportAlsoBody: false, hungryLoop: false,
    blueXpPct: 0, doubleDamage: false, projectileSpellHitMorePct: 0,
    projectileSpellCooldownFlat: 0, projectileSpellExtraProjectiles: 0,
    projectileSpellDurationLessPct: 0, projectileSpellCircle: false,
    noCostIfTriggered: false,
    triggeredBowCooldown: 0,
  };
  let any = false;
  const addSupport = (scope, level, name, source) => {
    const id = SUPPORT_ID_BY_NAME.get(name.trim().toLowerCase());
    if (!id) return;
    out.supports.push({id, level: Number(level), name: name.trim(), scope, source});
    any = true;
  };
  const def = item.uniqueId ? uniqueById.get(item.uniqueId) : null;
  def?.lines.forEach((line, index) => {
    const text = line.text;
    let m = text.match(SUPPORT_LINE);
    if (m) return addSupport(SCOPE_BY_WORD[m[1]], m[2], m[3], def.english);
    if ((m = text.match(/^\+(?:\((\d+)-(\d+)\)|(\d+))% to Quality of Socketed (Support )?Gems$/))) {
      out.quality.push({amount: rolled(item, index, Number(m[3] ?? m[1])),
        scope: m[4] ? 'support' : 'all'});
      any = true;
    } else if ((m = text.match(/^Gems Socketed in (Red|Green|Blue) Sockets have \+(\d+) to Level$/))) {
      out.levelMods.push({amount: Number(m[2]), color: m[1].toLowerCase()});
      any = true;
    } else if ((m = text.match(/^Gems Socketed in (Red|Green|Blue) Sockets have \+(\d+)% to Quality$/))) {
      out.quality.push({amount: Number(m[2]), scope: 'all', color: m[1].toLowerCase()});
      any = true;
    } else if ((m = text.match(/^Gems Socketed in (Red|Green|Blue) Sockets gain (\d+)% increased Experience$/))) {
      out.blueXpPct += Number(m[2]); any = true;
    } else if ((m = text.match(/^-(\d+) to Level of Socketed Non-Vaal Gems$/))) {
      out.levelMods.push({amount: -Number(m[1]), nonVaal: true}); any = true;
    } else if ((m = text.match(/^Socketed (Curse )?Gems have (\d+)% increased Reservation Efficiency$/))) {
      if (m[1]) out.curseReservationEfficiency += Number(m[2]) / 100;
      else out.reservationEfficiency += Number(m[2]) / 100;
      any = true;
    } else if ((m = text.match(/^Socketed Gems have (\d+)% reduced Reservation Efficiency$/))) {
      out.reservationEfficiency -= Number(m[1]) / 100; any = true;
    } else if (/^Socketed Gems Cost and Reserve Life instead of Mana$/.test(text)) {
      out.reservationLife = true; any = true;
    } else if (/^Socketed Gems have no Reservation$/.test(text)) {
      out.noReservation = true; any = true;
    } else if ((m = text.match(/^Socketed Gems have (\d+)% less Mana Cost$/))) {
      out.manaCostLess = Number(m[1]) / 100; any = true;
    } else if ((m = text.match(/^Socketed Gems fire (\d+) additional Projectiles$/))) {
      out.extraProjectiles += Number(m[1]); any = true;
    } else if (/^Socketed Gems fire Projectiles in a circle$/.test(text)) {
      out.circleProjectiles = true; any = true;
    } else if ((m = text.match(/^Socketed Melee Gems have (\d+)% increased Area of Effect$/))) {
      out.meleeAreaPct += Number(m[1]) / 100; any = true;
    } else if (/^You have Vaal Pact while all Socketed Gems are Red$/.test(text)) {
      out.vaalPactAllRed = true; any = true;
    } else if (/^Socketed Gems have Elemental Equilibrium$/.test(text)) {
      out.elementalEquilibrium = true; any = true;
    } else if (/^Socketed Gems have Secrets of Suffering$/.test(text)) {
      out.secretsOfSuffering = true; any = true;
    } else if (/^Socketed Support Gems can also Support Skills from your Main Hand$/.test(text)) {
      out.supportAlsoMainHand = true; any = true;
    } else if (/^Socketed Support Gems can also Support Skills from Equipped Body Armour$/.test(text)) {
      out.supportAlsoBody = true; any = true;
    } else if (/^Socketed Skills deal Double Damage$/.test(text)) {
      out.doubleDamage = true; any = true;
    } else if ((m = text.match(/^Socketed Projectile Spells deal ([\d.]+)% more Damage with Hits$/))) {
      out.projectileSpellHitMorePct += Number(m[1]) / 100; any = true;
    } else if ((m = text.match(/^Socketed Projectile Spells have \+([\d.]+) seconds to Cooldown$/))) {
      out.projectileSpellCooldownFlat += Number(m[1]); any = true;
    } else if ((m = text.match(/^Socketed Projectile Spells fire (\d+) additional Projectiles$/))) {
      out.projectileSpellExtraProjectiles += Number(m[1]); any = true;
    } else if ((m = text.match(/^Socketed Projectile Spells have ([\d.]+)% less Skill Effect Duration$/))) {
      out.projectileSpellDurationLessPct = 1 - (1 - out.projectileSpellDurationLessPct) * (1 - Number(m[1]) / 100);
      any = true;
    } else if (/^Socketed Projectile Spells fire Projectiles in a circle$/.test(text)) {
      out.projectileSpellCircle = true; any = true;
    } else if (/^Socketed Lightning Spells have no Cost if Triggered$/.test(text)) {
      out.noCostIfTriggered = true; any = true;
    } else if ((m = text.match(/^Socketed Triggered Bow Skills gain a ([\d.]+) second Cooldown$/))) {
      out.triggeredBowCooldown = Number(m[1]); any = true;
    } else if ((m = text.match(/^\+(\d+) to Level of Socketed (Golem|Herald|Vaal|Curse|Movement) Gems$/))) {
      // Only scopes with no mapped socketed*GemLevel stat channel are
      // settled here (Golem/Herald/Vaal/Movement; Curse kept from
      // before). Other scopes (Spell/Minion/Aura/...) already flow
      // through mapped socketed<Scope>GemLevel stats +
      // resolveGemLevel, so parsing them here too would double-count.
      // Movement gem levels need no spatial model (2026-12-31
      // boundary): abstracted movement-tagged gems in this item gain
      // the level, every other gem gains nothing.
      out.levelMods.push({amount: Number(m[1]),
        scope: m[2].toLowerCase()}); any = true;
    } else if (/^Consumes Socketed Uncorrupted Support Gems when they reach Maximum Level$/.test(text) ||
        /^Can Consume \d+ Uncorrupted Support Gems$/.test(text)) {
      out.hungryLoop = true; any = true;
    }
  });
  for (const mod of item.corruptionMods ?? []) {
    for (const text of corruptionById.get(mod.id) ?? []) {
      const m = text.match(SUPPORT_LINE);
      if (m) { addSupport(SCOPE_BY_WORD[m[1]], m[2], m[3], 'corruption'); continue; }
      // "+(5-10)% to Quality of Socketed Gems": rolled value rides on
      // corruptionMods, same quality channel as unique lines.
      if (/^\+\([\d.-]+\)% to Quality of Socketed Gems$/.test(text)) {
        out.quality.push({amount: mod.values?.[0] ?? 0, scope: 'all'});
        any = true;
      }
    }
  }
  // The Hungry Loop: consumed supports support socketed gems at the
  // level they reached (item.consumedSupports, written on consumption).
  for (const consumed of item.consumedSupports ?? []) {
    if (consumed?.id && Number.isFinite(consumed.level)) {
      out.supports.push({id: consumed.id, level: consumed.level,
        name: consumed.id, scope: 'all', source: 'The Hungry Loop'});
      any = true;
    }
  }
  return any ? out : null;
}

// Does an injected support's printed scope cover this skill definition?
export function socketedSupportApplies(scope, definition) {
  if (!scope || scope === 'all') return true;
  const tags = definition?.tags ?? [];
  const types = definition?.skillTypes ?? [];
  switch (scope) {
    case 'spell': return tags.includes('法术') || tags.includes('spell') || types.includes('Spell');
    case 'slam': return types.includes('Slam') || tags.includes('slam') || tags.includes('猛击');
    case 'minion': return tags.includes('召唤') || tags.includes('minion') || types.includes('CreatesMinion');
    case 'curse': return tags.includes('诅咒') || tags.includes('curse') || types.includes('Curse');
    case 'melee': return tags.includes('近战') || tags.includes('melee') || types.includes('Melee');
    default: return true;
  }
}

// Ashes of the Stars: +N% to Quality of all Skill Gems. Scanned from
// equipped uniques (rolled value) so gem-loadout can add it to every
// gem member's qualityBonus; the stats key allSkillGemQuality carries
// the same value through the panel channel.
export function globalSkillGemQualityBonus(state) {
  let total = 0;
  for (const item of Object.values(state?.equipment ?? {})) {
    if (!item?.uniqueId) continue;
    const def = uniqueById.get(item.uniqueId);
    def?.lines.forEach((line, index) => {
      const m = line.text.match(/^\+(?:\((\d+)-(\d+)\)|(\d+))% to Quality of all Skill Gems$/);
      if (m) total += rolled(item, index, Number(m[3] ?? m[1]));
    });
  }
  return total;
}
