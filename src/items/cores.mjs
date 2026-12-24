// These effects resolve once, after equipment and passive bonuses, before
// attributes, support multipliers, keystone overrides and defensive caps.
export const OUTER_CORES={
  warrior:['kilnHeart','炉心熔甲','熔去一半装备与天赋提供的护甲，每熔去 10 点获得 1 点最大生命，最多 180 点。','heart'],
  ranger:['galeStep','逆风逐影','投射物技能每 50 点闪避值获得 1% 攻击速度，最多 20%；所有技能的命中值减半。','wind'],
  witch:['starDebt','借星之债','每 10 点能量护盾获得 2% 法术伤害，最多 40%；最大生命降低 12%（与生命提高相加）。','book'],
  duelist:['openGuard','卸守强袭','失去攻击格挡，每失去 1 个百分点，攻击技能伤害提高 2%，最多提高 40%。','swords'],
  templar:['winterVow','霜钟誓约','每 2 点每秒生命回复获得 1 个百分点法术格挡，最多 15 个百分点；每秒生命回复减半。','shield'],
  shadow:['veilEdge','薄暮赌局','每 100 点命中值增加 5 个百分点暴击倍率，最多 50 个百分点；基础暴击率乘以 0.8。','crosshair'],
  scion:['equalStars','三曜同蚀','每 3 点最低属性（力、敏、智）提高 1% 伤害，最多 30%；三项属性各失去其共同最低值的一半，向下取整。','gem']
};

export function applyCores(r,s,skill){
  // Read all budgets before applying the prices. No core can feed itself.
  const low=Math.max(0,Math.min(r.strength,r.dexterity,r.intelligence)+r.allAttributes);
  const accuracy=(r.accuracy+2*(r.dexterity+r.allAttributes))*(1+r.accuracyPct);
  if(r.kilnHeart){r.armor*=.5;r.maxHp+=Math.min(180,Math.floor(r.armor/10));}
  if(r.galeStep){
    if(skill.tags.includes('投射物'))r.attackSpeed+=Math.min(20,Math.floor(r.evasionRating/50))*.01;
    r.accuracyPct=(1+r.accuracyPct)*.5-1;
  }
  if(r.starDebt){r.spellDamagePct+=Math.min(20,Math.floor(r.energyShield/10))*.02;r.hpPct-=.12;}
  if(r.openGuard){
    if(skill.tags.includes('攻击'))r.damagePct+=Math.min(.4,r.block*2);
    r.block=0;
  }
  if(r.winterVow){r.spellBlock+=Math.min(15,Math.floor(r.regen/2))*.01;r.regen*=.5;}
  if(r.veilEdge){r.critMulti+=Math.min(10,Math.floor(accuracy/100))*.05;r.critChance*=.8;}
  if(r.equalStars){
    r.damagePct+=Math.min(30,Math.floor(low/3))*.01;
    const price=Math.floor(low/2);r.strength-=price;r.dexterity-=price;r.intelligence-=price;
  }
}
