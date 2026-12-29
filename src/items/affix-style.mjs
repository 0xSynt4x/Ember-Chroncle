// Tier styling for equipment affixes.
//
// Backgrounds: important T1 purple, other T1 teal/green, T2 blue.
// "Important" is a semantic core-affix classification, not a spawn-weight
// cutoff: T1 life, resistances and movement speed have ordinary weights
// but are core rolls, while some rare niche rolls are not.
//
// Text colours borrow the old category palette (weapon red, elemental
// blue, spell green, global purple, effective-life orange, speed teal,
// minion pink, quantity gold) but are NOT a generic always-on colouring:
// only T1 (bold) and T2 (regular) affixes get category text colour, T3+
// stays original blue. Tier numbers already rank the full affix series
// on that specific base (see pob-mods candidates()), so T1/T2 here are
// always the highest/second-highest tier that base can roll; item level
// only gates whether a tier can roll, it never promotes a low tier.
// Category text colour stacks with the tier background; original special
// text colours (fractured gold, crafted light blue) still win in CSS.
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

// Category of one affix line, checked in priority order so hybrids take
// their most specific identity (minion life is pink, not orange; added
// fire damage to attacks is elemental blue, not weapon red). Anything
// with no specific category (attributes, defence, crit, charges, flask,
// gem levels, aura/curse, reflect-adjacent niche rolls...) is global.
const CATEGORY_PATTERNS = [
  ['quantity', /Item Quantity|Item Rarity|Quantity of Items|Rarity of Items|Divination Card/i],
  ['minion', /Minion|Spectre|Zombie|Skeleton|Golem|Totem|Ballista|Offering|Raised|Summoned/i],
  ['speed', /Movement Speed|Action Speed|Projectile Speed|Warcry Speed|Cooldown Recovery|Onslaught|Tailwind|Adrenaline|Elusive/i],
  ['life', /maximum Life|maximum Energy Shield|maximum Mana|maximum Ward|increased maximum (?:Life|Energy Shield|Mana)|% increased (?:Life|Energy Shield|Mana)(?! Regeneration)|increased [^.]*\b(?:Life|Energy Shield)\b|Life Regeneration|Regenerate [^.]*\b(?:Life|Mana)\b|Life [^.]*per second|Energy Shield Recharge|Mana Regeneration|Leeched as Life|Life Leech|Mana Leech|Recovery [^.]*Leech|Recouped as Life|Flask (?:Life|Mana) Recovery|(?:Grants|Gain|Recover) [^.]*\b(?:Life|Mana|Energy Shield)\b|Life (?:Gain|on Hit|on Kill|on Block)|Energy Shield (?:on|gained)|Mana on (?:Hit|Kill|Block)|Mind over Matter|Damage taken from Mana/i],
  ['element', /Fire|Cold|Lightning|Elemental|Chaos|Ignit|Freeze|Shock|Chill|Poison|Burning|Exposure|Resistances|Flammability|Frostbite|Conductivity|Despair|Herald of (?:Ash|Ice|Thunder)|Grants Level [^.]* (?:Wrath|Anger|Hatred|Envy) Skill|Penetrat.*Resistance|Resistance.*Penetrat/i],
  ['spell', /Spell(?! Suppression| Block)|Cast Speed|Cast [^.]* when|Trigger|Brand/i],
  ['weapon', /Attack|Melee|Bow|Arrow|Accuracy|Weapon|Strike Skills|Physical Damage(?! Reduction| taken)|Bleed|Impale|Rage|Wand|Dagger|Claw|Axe|Sword|Mace|Staff/i],
];

export function affixCategory(affix, def) {
  const lines = def?.lines?.length ? def.lines
    : [def?.group || '', affix?.name || '', affix?.stat || ''];
  for (const line of lines) {
    // Defence lines mentioning attack/spell damage are global, not
    // weapon/spell rolls (block, suppression, damage taken/reduction).
    if (/Chance to Block|Suppress Spell|Spell Suppression|additional Physical Damage Reduction|Damage taken from|reduced [^.]*Damage taken|Avoid|Immune|Cannot be|Unaffected/i.test(line))
      continue;
    // Attack+cast hybrids are global rather than arbitrarily one side
    // (minion attack+cast speed stays minion pink).
    if (/Attack and Cast Speed|Attack, Cast/i.test(line) &&
        !/Minion/i.test(line)) return 'global';
    for (const [category, pattern] of CATEGORY_PATTERNS)
      if (pattern.test(line)) return category;
  }
  return 'global';
}

export function affixTierClass(affix, def) {
  if (affix?.tier === 1)
    return `${isImportantAffix(affix, def)
      ? 'roll-tier-1 roll-tier-1-important'
      : 'roll-tier-1 roll-tier-1-other'} roll-cat-${affixCategory(affix, def)} roll-tier-text-1`;
  if (affix?.tier === 2)
    return `roll-tier-2 roll-cat-${affixCategory(affix, def)} roll-tier-text-2`;
  return '';
}
