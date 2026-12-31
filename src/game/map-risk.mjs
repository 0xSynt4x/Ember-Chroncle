// PoE 3.19 map modifiers: pool selection, value rolls, validation,
// Chinese display text and bonus aggregation. The pool itself is
// generated into src/data/map-mod-data.mjs by
// tools/import-map-mods-319.mjs (157 mods: 81 prefixes, 76 suffixes).
// A rolled instance is {id, values:[...]} with one integer per stat
// line of the definition, in definition order.
import {MAP_MOD_DEFS} from '../data/map-mod-data.mjs';

export const MAP_MOD_BY_ID = new Map(MAP_MOD_DEFS.map(def => [def.id, def]));
export const mapModDef = id => MAP_MOD_BY_ID.get(id);

// Tier bands: low T1-5, mid T6-10, top T11-16 (spawn-weight tags
// low_tier_map / mid_tier_map / top_tier_map in the source data).
export const mapTierBand = tier => tier <= 5 ? 0 : tier <= 10 ? 1 : 2;

// Affix caps by rarity. Corrupted rare maps (Vaal 8-mod outcome) hold
// 4 prefixes + 4 suffixes; every other rare holds 3 + 3.
export function mapAffixCaps(map) {
  if (map.rarity === 'magic') return {prefix: 1, suffix: 1};
  if (map.rarity === 'rare') return map.corrupted ? {prefix: 4, suffix: 4} : {prefix: 3, suffix: 3};
  return {prefix: 0, suffix: 0};
}

// Mods that may still be added to this map: spawn weight > 0 in the
// map's tier band, affix side not full, mod group not already present
// (same-group exclusion, as on equipment).
export function mapModOptions(map, caps = mapAffixCaps(map)) {
  const band = mapTierBand(map.tier);
  const usedGroups = new Set();
  const counts = {prefix: 0, suffix: 0};
  for (const mod of map.mods) {
    const def = MAP_MOD_BY_ID.get(mod.id);
    if (!def) continue;
    usedGroups.add(def.group);
    counts[def.type]++;
  }
  return MAP_MOD_DEFS.filter(def =>
    def.weights[band] > 0 && counts[def.type] < caps[def.type] &&
    !usedGroups.has(def.group));
}

export function rollMapModValues(def, rand) {
  return def.stats.map(([, min, max]) =>
    min + Math.floor(rand() * (max - min + 1)));
}

// Weighted pick from the eligible pool; returns the rolled instance or
// null when nothing can be added.
export function rollMapMod(map, rand, caps) {
  const options = mapModOptions(map, caps);
  if (!options.length) return null;
  const band = mapTierBand(map.tier);
  const total = options.reduce((sum, def) => sum + def.weights[band], 0);
  let pick = rand() * total;
  let def = options[options.length - 1];
  for (const option of options) {
    pick -= option.weights[band];
    if (pick < 0) { def = option; break; }
  }
  return {id: def.id, values: rollMapModValues(def, rand)};
}

// Save validation: known id, one integer per stat line, each inside
// its rolled range. Band eligibility is NOT required: Harbinger/Vaal
// tier upgrades keep already-rolled mods, as in the original.
export function validMapModInstance(mod) {
  const def = MAP_MOD_BY_ID.get(mod?.id);
  if (!def || !Array.isArray(mod.values) ||
      mod.values.length !== def.stats.length) return false;
  return def.stats.every(([, min, max], i) =>
    Number.isInteger(mod.values[i]) && mod.values[i] >= min && mod.values[i] <= max);
}

const HIDDEN_STATS = new Set(['dummy_stat_display_nothing',
  'map_extra_content_weighting', 'map_ground_effect_patches_per_100_tiles',
  'map_ground_effect_radius', 'map_ignore_rogue_exile_rarity_bias',
  'map_item_drop_quantity_+%','map_item_drop_rarity_+%','map_pack_size_+%']);

// Chinese display lines for one rolled mod (header quantity/rarity/
// pack-size are shown separately by the UI).
export function mapModLines(mod) {
  const def = MAP_MOD_BY_ID.get(mod?.id);
  if (!def) return [];
  const shown = [];
  let lineIndex = 0;
  def.stats.forEach(([statId], i) => {
    if (HIDDEN_STATS.has(statId)) return;
    const template = def.lines[lineIndex++];
    if (template) shown.push(template.replace('{0}', String(mod.values[i])));
  });
  return shown;
}
export const mapRiskText = (map, mod) => mapModLines(mod).join('；');

// Aggregate rolled mods into settlement channels. Percentages become
// fractions; "more/less" (final) stats stay separate from increased
// pools so the engine can apply them in the original order.
export function aggregateMapMods(mods) {
  const b = {
    hp: 1, damage: 1, speed: 0, moveSpeed: 0,
    bossHp: 1, bossDamage: 1, bossSpeed: 0, bossAoE: 0, monsterAoE: 0,
    quantity: 0, rarity: 0, packSize: 0,
    critIncrease: 0, critMultiAdd: 0, ailmentChance: 0,
    extraFire: 0, extraCold: 0, extraLightning: 0,
    monsterResist: 0, monsterChaosResist: 0, monsterPhysicalReduction: 0,
    reflectPhysical: 0, reflectElemental: 0,
    avoidElementalAilments: 0, avoidPoisonBleedImpale: 0,
    spellSuppression: 0, critExtraTakenReduced: 0,
    hexproof: false, curseEffectLess: 0, cannotStun: false,
    cannotTaunt: false, actionSpeedFloor: false, cannotLeech: false,
    esFromLife: 0, enemyAccuracyPct: 0, enemyImpaleChance: 0,
    enemyBlind: false, enemyMaim: false, enemyHinder: false,
    enemyPoison: false, enemyAlwaysIgnite: false,
    enemyChargeGain: {frenzy: false, power: false, endurance: false},
    stealCharges: false, chain: 0, projectiles: 0,
    magicPacksMore: 0, rarePacksIncreased: 0, bloodlines: false,
    nemesis: false, rogueExiles: 0, beyond: false,
    possessedBoss: false, twinned: false, totemPacks: false,
    inhabited: null, monsterVariety: false,
    ground: {burningRate: 0, desecratedRate: 0, chilledMagnitude: 0,
      shockedMagnitude: 0, consecratedRegenPct: 0},
    maxResistAdd: 0, lessRegen: 0, noRegen: false, recoveryFinal: 0,
    accuracyFinal: 0, blockReduced: 0, armourFinal: 0, aoeFinal: 0,
    cooldownFinal: 0, auraEffectAdd: 0, flaskChargesAdd: 0,
    buffExpireFaster: 0, suppressedPreventAdd: 0, cannotExpose: false,
    curses: {}, lessDamage: 0, reward: 1,
  };
  const inhabited = {
    map_packs_are_abomination_monsters: 'abomination',
    map_packs_are_animals: 'animal',
    map_packs_are_demons: 'demon',
    map_packs_are_ghosts: 'ghost',
    map_packs_are_goatmen: 'goatman',
    map_packs_are_humanoids: 'humanoid',
    map_packs_are_kitava: 'kitava',
    map_packs_are_lunaris: 'lunaris',
    map_packs_are_sea_witches_and_spawn: 'seaWitch',
    map_packs_are_skeletons: 'skeleton',
    map_packs_are_solaris: 'solaris',
    map_packs_are_undead_and_necromancers: 'undead',
    map_packs_fire_projectiles: 'ranged',
  };
  for (const mod of mods || []) {
    const def = MAP_MOD_BY_ID.get(mod.id);
    if (!def) continue;
    b.quantity += def.quantity / 100;
    b.rarity += def.rarity / 100;
    b.packSize += def.packSize / 100;
    def.stats.forEach(([statId], i) => {
      const v = mod.values[i];
      const pct = v / 100;
      switch (statId) {
        case 'map_monsters_life_+%': b.hp *= 1 + pct; break;
        case 'map_monsters_damage_+%': b.damage += pct; break;
        case 'map_monsters_attack_speed_+%':
        case 'map_monsters_cast_speed_+%': b.speed += pct / 2; break;
        case 'map_monsters_movement_speed_+%': b.moveSpeed += pct; break;
        case 'map_boss_maximum_life_+%': b.bossHp *= 1 + pct; break;
        case 'map_boss_damage_+%': b.bossDamage += pct; break;
        case 'map_boss_attack_and_cast_speed_+%': b.bossSpeed += pct; break;
        case 'map_boss_area_of_effect_+%': b.bossAoE += pct; break;
        case 'map_monsters_area_of_effect_+%': b.monsterAoE += pct; break;
        case 'map_monsters_critical_strike_chance_+%': b.critIncrease += pct; break;
        case 'map_monsters_critical_strike_multiplier_+': b.critMultiAdd += pct; break;
        case 'map_monsters_%_chance_to_inflict_status_ailments': b.ailmentChance += pct; break;
        case 'map_monsters_%_physical_damage_to_add_as_fire': b.extraFire += pct; break;
        case 'map_monsters_%_physical_damage_to_add_as_cold': b.extraCold += pct; break;
        case 'map_monsters_%_physical_damage_to_add_as_lightning': b.extraLightning += pct; break;
        case 'map_monsters_additional_elemental_resistance': b.monsterResist += pct; break;
        case 'map_monsters_additional_chaos_resistance': b.monsterChaosResist += pct; break;
        case 'map_monsters_additional_physical_damage_reduction': b.monsterPhysicalReduction += pct; break;
        case 'map_monsters_reflect_%_physical_damage': b.reflectPhysical += pct; break;
        case 'map_monsters_reflect_%_elemental_damage': b.reflectElemental += pct; break;
        case 'map_monsters_avoid_elemental_ailments_%': b.avoidElementalAilments += pct; break;
        case 'map_monsters_avoid_poison_bleed_impale_%': b.avoidPoisonBleedImpale += pct; break;
        case 'map_monsters_spell_suppression_chance_%': b.spellSuppression += pct; break;
        case 'map_monsters_base_self_critical_strike_multiplier_-%': b.critExtraTakenReduced += pct; break;
        case 'map_monsters_are_hexproof': b.hexproof = true; break;
        case 'map_monsters_curse_effect_on_self_+%_final': b.curseEffectLess += -pct; break;
        case 'map_monsters_cannot_be_stunned': b.cannotStun = true; break;
        case 'map_monsters_cannot_be_taunted': b.cannotTaunt = true; break;
        case 'map_monsters_movement_speed_cannot_be_reduced_below_base': b.actionSpeedFloor = true; break;
        case 'map_monsters_cannot_be_leeched_from': b.cannotLeech = true; break;
        case 'map_monsters_maximum_life_%_to_add_to_maximum_energy_shield': b.esFromLife += pct; break;
        case 'map_monsters_accuracy_rating_+%': b.enemyAccuracyPct += pct; break;
        case 'map_monsters_chance_to_impale_%': b.enemyImpaleChance += pct; break;
        case 'map_monsters_chance_to_blind_on_hit_%': b.enemyBlind = true; break;
        case 'map_monsters_maim_on_hit_%_chance': b.enemyMaim = true; break;
        case 'map_monsters_spells_chance_to_hinder_on_hit_%_chance': b.enemyHinder = true; break;
        case 'map_monsters_poison_on_hit': b.enemyPoison = true; break;
        case 'map_monsters_always_ignite': b.enemyAlwaysIgnite = true; break;
        case 'map_monsters_add_frenzy_charge_on_hit_%': b.enemyChargeGain.frenzy = true; break;
        case 'map_monsters_add_power_charge_on_hit_%': b.enemyChargeGain.power = true; break;
        case 'map_monsters_add_endurance_charge_on_hit_%': b.enemyChargeGain.endurance = true; break;
        case 'map_monsters_steal_charges': b.stealCharges = true; break;
        case 'map_monster_skills_chain_X_additional_times': b.chain += v; break;
        case 'map_monsters_additional_number_of_projecitles': b.projectiles += v; break;
        case 'map_number_of_magic_packs_+%': b.magicPacksMore += pct; break;
        case 'map_number_of_rare_packs_+%': b.rarePacksIncreased += pct; break;
        case 'map_magic_pack_mod_rules': b.bloodlines = true; break;
        case 'map_rare_monsters_have_nemesis_mod': b.nemesis = true; break;
        case 'map_spawn_extra_exiles': b.rogueExiles += v; break;
        case 'map_beyond_rules': b.beyond = true; break;
        case 'map_boss_is_possessed': b.possessedBoss = true; break;
        case 'map_spawn_two_bosses': b.twinned = true; break;
        case 'map_packs_are_totems': b.totemPacks = true; break;
        case 'map_additional_number_of_packs_to_choose': b.monsterVariety = true; break;
        case 'map_base_ground_fire_damage_to_deal_per_10_seconds':
          b.ground.burningRate += v / 10; break;
        case 'map_base_ground_desecration_damage_to_deal_per_minute':
          b.ground.desecratedRate += v / 60; break;
        case 'map_ground_ice_base_magnitude': b.ground.chilledMagnitude += pct; break;
        case 'map_ground_lightning_base_magnitude': b.ground.shockedMagnitude += pct; break;
        case 'map_ground_consecrated_life_regeneration_rate_per_minute_%':
          b.ground.consecratedRegenPct += v / 60 / 100; break;
        case 'map_additional_player_maximum_resistances_%': b.maxResistAdd += pct; break;
        case 'map_player_life_and_es_recovery_speed_+%_final':
          b.lessRegen += -pct; b.recoveryFinal += pct; break;
        case 'map_players_no_regeneration_including_es': b.noRegen = true; break;
        case 'map_player_accuracy_rating_+%_final': b.accuracyFinal += pct; break;
        case 'map_players_block_chance_+%': b.blockReduced += -pct; break;
        case 'map_players_armour_+%_final': b.armourFinal += pct; break;
        case 'map_players_skill_area_of_effect_+%_final': b.aoeFinal += pct; break;
        case 'map_player_cooldown_speed_+%_final': b.cooldownFinal += pct; break;
        case 'map_player_non_curse_aura_effect_+%': b.auraEffectAdd += pct; break;
        case 'map_player_charges_gained_+%': b.flaskChargesAdd += pct; break;
        case 'map_player_buff_time_passed_+%_only_buff_category': b.buffExpireFaster += pct; break;
        case 'map_players_spell_damage_%_suppressed': b.suppressedPreventAdd += pct; break;
        case 'map_player_cannot_expose': b.cannotExpose = true; break;
        case 'map_player_has_level_X_elemental_weakness': b.curses['pob-elemental-weakness'] = v; break;
        case 'map_player_has_level_X_enfeeble': b.curses['pob-enfeeble'] = v; break;
        case 'map_player_has_level_X_temporal_chains': b.curses['mechanic-curse-chains'] = v; break;
        case 'map_player_has_level_X_vulnerability': b.curses['pob-vulnerability'] = v; break;
        default:
          if (inhabited[statId]) b.inhabited = inhabited[statId];
          break;
      }
    });
  }
  // Fleet rolls attack and cast speed as separate lines with the same
  // range; the pack has one action interval, so speed above is their
  // average (each line contributed half). Boss speed is one line.
  b.enemyExtraAs = {fire: b.extraFire, cold: b.extraCold,
    lightning: b.extraLightning, chaos: 0};
  if (b.critIncrease || b.critMultiAdd) {
    b.enemyCritChance = 0.05 * (1 + b.critIncrease);
    b.enemyCritExtra = 0.30 + b.critMultiAdd;
  }
  return b;
}
