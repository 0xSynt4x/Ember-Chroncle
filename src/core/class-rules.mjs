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

export const CLASS_RULES = {
  warrior:{weapons:['axe','mace','sword'],weapon:'axe',base:'锈斧',skill:'heavy'},
  ranger:{weapons:['bow','dagger','claw'],weapon:'bow',base:'粗制弓',skill:'split'},
  witch:{weapons:['wand','staff','dagger'],weapon:'wand',base:'朽木法杖',skill:'fireball'},
  duelist:{weapons:['sword','axe','bow'],weapon:'sword',base:'锈剑',skill:'cleave'},
  templar:{weapons:['sceptre','mace','staff'],weapon:'sceptre',base:'朽木权杖',skill:'smite'},
  shadow:{weapons:['dagger','claw','wand'],weapon:'dagger',base:'玻璃利片',skill:'viper'},
  scion:{weapons:Object.keys(WEAPON_TYPES),weapon:'sword',base:'锈刺剑',skill:'cleave'},
};

export const canUseWeapon = (classId,type)=>CLASS_RULES[classId]?.weapons.includes(type)===true;
export const weaponNames = types=>types.map(id=>WEAPON_TYPES[id]?.name||id).join('、');
export const weaponFallback = type=>({axe:'heavy',mace:'heavy',sword:'cleave',bow:'split',wand:'fireball',staff:'fireball',sceptre:'smite',dagger:'viper',claw:'viper'})[type];
