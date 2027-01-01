// Existing 3.19 restorations must survive the newer vendored PoB import.
// Source: PoB v2.21.1 src/Data/Uniques/{shield,ring,body}.lua.
// Perfidy uses this project's approved stage wording and random-banner slot.
export const UNIQUE_319_LINE_OVERRIDES = {
  Lycosidae: [
    ['+(10-20) to maximum Life',true],
    ['+(120-160) to Armour'],['+(30-40) to maximum Life'],
    ["Your hits can't be Evaded"],['+(3-5)% Chance to Block'],
    ['Adds 250 to 300 Cold Damage to Counterattacks'],
  ],
  Perfidy: [
    ['You can have up to 2 Banners'],['(25-40)% increased Melee Damage'],
    ['+(60-90) to maximum Life'],
    ['Melee Hits grant 1 Stage to Banners, up to 5 per second'],
    ['<Two random Banner buff mods>'],
  ],
  'Fated End': [
    ['+(20-30) to maximum Mana',true],['+(20-40) to Intelligence'],
    ['Curse Skills have (8-12)% increased Cast Speed'],
    ['Hexes you inflict have their Effect increased by twice their Doom instead'],
    ['Hexes have (-20-20)% reduced Doom gain rate'],
    ['Hexes expire 0.5 seconds after reaching maximum Doom'],
  ],
};
