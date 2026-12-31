import {ITEM_BASES} from '../data/item-base-data.mjs';
export const WEAPON_TYPES = {
  axe:{name:'斧',icon:'axe'},
  mace:{name:'锤',icon:'hammer'},
  sword:{name:'剑',icon:'sword'},
  bow:{name:'弓',icon:'bow'},
  wand:{name:'魔杖',icon:'wand'},
  staff:{name:'长杖',icon:'staff'},
  sceptre:{name:'权杖',icon:'sceptre'},
  dagger:{name:'匕首',icon:'dagger'},
  claw:{name:'爪',icon:'claw'},
};

for(const [id,type] of Object.entries(WEAPON_TYPES))type.bases=ITEM_BASES.filter(b=>b.weaponType===id).map(b=>b.name);

// Starting skill socketed in the starter weapon, per PoE 3.19
// (Twilight Strand first-corpse guaranteed gem): Marauder Heavy
// Strike, Ranger Burning Arrow, Witch Fireball, Duelist Double
// Strike, Templar Glacial Hammer (Holy Strike is post-3.19),
// Shadow Viper Strike, Scion Spectral Throw.
export const CLASS_RULES = {
  warrior:{weapon:'axe',base:'锈斧',skill:'heavy'},
  ranger:{weapon:'bow',base:'粗制弓',skill:'pob-burning-arrow'},
  witch:{weapon:'wand',base:'朽木法杖',skill:'fireball'},
  duelist:{weapon:'sword',base:'锈剑',skill:'double'},
  templar:{weapon:'sceptre',base:'朽木权杖',skill:'pob-glacial-hammer'},
  shadow:{weapon:'dagger',base:'玻璃利片',skill:'viper'},
  scion:{weapon:'sword',base:'锈刺剑',skill:'pob-spectral-throw'},
};
