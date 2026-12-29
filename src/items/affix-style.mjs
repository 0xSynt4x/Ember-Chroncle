// Tier-background classification for equipment affixes.
//
// The user asked for important T1 affixes to use a purple background,
// other T1 affixes teal/green, and T2 affixes blue. "Important" is a
// semantic core-affix classification, not a spawn-weight cutoff: T1 life,
// resistances and movement speed have ordinary weights but are core rolls,
// while some rare niche rolls are not. This only chooses the background;
// original modifier text colours are handled separately in CSS.
const IMPORTANT_PATTERNS = [
  /maximum Life|maximum Energy Shield|increased maximum (?:Life|Energy Shield)|% increased Life(?! Regeneration)|increased .*Energy Shield(?! Recharge)/i,
  /to [^.]*Resistance|maximum [^.]*Resistance|Resistance [^.]*maximum|Elemental Resistances/i,
  /Movement Speed|Action Speed/i,
  /Spell Suppression|Suppress Spell Damage|Chance to Block|Block Chance|Spell Block|Physical Damage Reduction|reduced [^.]*Damage taken|less Damage taken|Damage taken as|Avoid Elemental Ailments|Avoid being Stunned|Cannot be (?:Frozen|Chilled|Shocked|Ignited|Poisoned|Bleeding|Stunned)|Immune to/i,
  /Socketed Gems are Supported|Level of Socketed|Level of all [^.]*Gems|Socketed Skills|Grants Level [^.]*Skill|Trigger|Cast [^.]* when/i,
  /additional (?:Projectile|Arrow|Chain|Fork|Pierce|Curse|Totem|Trap|Mine|Brand)|Projectiles? (?:Pierce|Fork|Chain)|Arrows? Pierce/i,
  /Area of Effect|Projectile Speed|Cooldown Recovery Rate|Impale Effect|Melee Strike Range/i,
  /Penetrat|Damage over Time Multiplier|extra [^.]*Damage|Gain [^.]* as Extra|Convert [^.]*Damage|Double Damage|Explode|can't be Evaded|Culling Strike|Intimidate|Unnerve|Crush/i,
  /Reservation Efficiency|Aura Effect|Curse Effect|Mark Effect|Banner[^.]*Effect|Effect of [^.]*Aura/i,
  /maximum [^.]*Charges|minimum [^.]*Charges|gain [^.]*Charge|Charges on (?:Hit|Kill)|Charge on (?:Hit|Kill)/i,
  /Item Quantity|Item Rarity|Quantity of Items|Rarity of Items/i,
  /Leeched as|Leech[^.]*Recovery|Recovery per second from Leech|increased [^.]*Leech/i,
  /Minion[^.]*(?:Damage|Life|Speed|Critical|Resistance)|maximum number of [^.]*(?:Minion|Golem|Spectre|Zombie|Skeleton|Totem|Trap|Mine|Brand)|additional [^.]*Minion/i,
  /Trap Throwing Speed|Mine Throwing Speed|Trap Damage|Mine Damage|Totem Damage|Brand Damage/i,
  /Flasks? (?:applied to you have|have) [^.]*increased Effect|increased Flask Effect(?! Duration)|Flask Charges gained|Flasks do not consume|Flasks not to consume|Chance for[^.]*Flask[^.]*consume/i,
  /Total Mana Cost|Mana Cost Efficiency|reduced Mana Cost/i,
  /Recoup|(?:Life|Mana|Energy Shield) on Block|% of (?:Life|Mana|Energy Shield) on Kill/i,
  /Onslaught|Unholy Might|Adrenaline|Fortify|Tailwind|Elusive|Phasing|Arcane Surge|Berserk|Rage/i,
  /Damage taken from Mana before Life|Mind over Matter/i,
  /increased [^.]*Damage(?! taken)|more [^.]*Damage|Damage Multiplier/i,
  /Adds [^.]*Damage/i,
  /Critical Strike Chance|Critical Strike Multiplier|Attack Speed|Cast Speed/i,
  /increased Effect of (?:Shock|Chill|Freeze|Ignite|Poison|Bleeding|Withered|Exposure|Intimidate|Unnerve|Crush|Sap|Brittle|Scorch)/i,
  /Chance to (?:Ignite|Freeze|Shock|Poison|Bleed|Impale)|Damaging Ailments deal damage faster/i,
  /Cannot Be Changed|Crafted Modifiers|Cannot roll (?:Attack|Caster)/i,
];

export function isImportantAffix(affix, def) {
  if (affix?.elevated || def?.elevated) return true;
  if (def?.effects?.some(effect => effect.supportId)) return true;
  const lines = def?.lines?.length ? def.lines : [affix?.name || ''];
  // Niche rolls (reflect, light radius, requirements, stun/block recovery,
  // flat regeneration, accuracy, pure defence/mana/attributes, flask
  // duration/recovery) simply match no core pattern above. Checking per
  // line keeps hybrids important when another line is a core roll.
  return lines.some(line =>
    IMPORTANT_PATTERNS.some(pattern => pattern.test(line)));
}

export function affixTierClass(affix, def) {
  if (affix?.tier === 1)
    return isImportantAffix(affix, def)
      ? 'roll-tier-1 roll-tier-1-important'
      : 'roll-tier-1 roll-tier-1-other';
  if (affix?.tier === 2) return 'roll-tier-2';
  return '';
}
