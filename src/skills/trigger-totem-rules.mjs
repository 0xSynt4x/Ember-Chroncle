import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {POB_SUPPORT_SECONDARY} from './pob-support-link-rules.mjs';

// Original trigger/totem support mechanics. Damage/cooldown values come from
// the PoB secondary-effect rows in pob-support-link-rules.mjs and the
// GEM_LEVEL_DATA level rows; nothing here invents numbers.
const rowValue = (id, level, stat) =>
  GEM_LEVEL_DATA[id]?.levelRows?.[Math.min(20, Math.max(1, level)) - 1]?.statValues?.[stat];

const secondaryValue = (effect, level) =>
  POB_SUPPORT_SECONDARY[effect]?.values?.[Math.min(40, Math.max(1, level)) - 1];

// Awakened Cast On Critical Strike secondary rows (SupportCastOnCritTriggeredPlus
// in PoB sup_dex.lua): damage % final and base spell cooldown speed %.
const AWAKENED_COC_DAMAGE = [-9,-9,-8,-8,-7,-7,-6,-6,-5,-5,-5,-4,-4,-4,-3,-3,-3,-3,-3,-2];
const AWAKENED_COC_CDR = [10,13,16,19,22,25,28,31,34,37,38,40,41,43,44,46,47,49,50,52];

export const TRIGGER_SUPPORTS = {
  'pob-support-cast-on-critical-strike': {
    event:'crit', partner:'attack', cooldown:.15, manaMultiplier:1.2,
    damagePct:level => secondaryValue('SupportCastOnCriticalStrike', level) ?? 0,
  },
  'pob-support-awakened-cast-on-critical-strike': {
    event:'crit', partner:'attack', manaMultiplier:1.2,
    cooldown:level => .15 / (1 + (AWAKENED_COC_CDR[Math.min(20, Math.max(1, level)) - 1] ?? 0) / 100),
    damagePct:level => AWAKENED_COC_DAMAGE[Math.min(20, Math.max(1, level)) - 1] ?? 0,
  },
  'pob-support-cast-on-melee-kill': {
    event:'meleeKill', partner:'melee', cooldown:.15, manaMultiplier:1.2,
    damagePct:level => secondaryValue('SupportCastOnMeleeKill', level) ?? 0,
  },
  'pob-support-cast-on-death': {
    event:'death', partner:null, cooldown:0, manaMultiplier:0,
    damagePct:level => rowValue('pob-support-cast-on-death', level,
      'cast_on_death_damage_+%_final_while_dead') ?? 0,
  },
  'pob-support-cast-on-ward-break': {
    event:'wardBreak', partner:null, cooldown:1, manaMultiplier:2,
    damagePct:level => rowValue('pob-support-cast-on-ward-break', level,
      'cast_on_ward_break_damage_+%_final') ?? 0,
  },
  'pob-support-cast-while-channelling': {
    event:'channel', partner:'channel', manaMultiplier:1.2, damagePct:() => -20,
    period:level => (rowValue('pob-support-cast-while-channelling', level,
      'cast_while_channelling_time_ms') ?? 400) / 1000,
  },
  'pob-support-awakened-cast-while-channelling': {
    event:'channel', partner:'channel', manaMultiplier:1.2, damagePct:() => 0,
    period:level => (rowValue('pob-support-awakened-cast-while-channelling', level,
      'cast_while_channelling_time_ms') ?? 340) / 1000,
  },
};

export const TOTEM_SUPPORTS = {
  'pob-support-spell-totem': {kind:'spell', speedFinal:-40, extraLimit:0},
  'pob-support-ballista-totem': {kind:'ballista', speedFinal:-50, extraLimit:2},
};

export const MULTIPLE_TOTEMS_ID = 'pob-support-multiple-totems';
export const TOTEM_DURATION = 8; // base_totem_duration 8000ms in PoB rows.

export function totemDamagePct(supportId, level, multipleLevel) {
  let pct = rowValue(supportId, level, 'support_totem_damage_+%_final') ?? 0;
  if (multipleLevel) {
    pct += rowValue(MULTIPLE_TOTEMS_ID, multipleLevel,
      'support_additional_totem_damage_+%_final') ?? 0;
  }
  return pct;
}
