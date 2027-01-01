import {MONSTER_MOD_319_DATA} from '../data/monster-mods-319.mjs';

// Berserker's exported stats are the values at zero life. The 3.19
// modifier scales them linearly with life lost, rather than applying a
// timed low-life buff. Empowered Elements is a five-affinity, 4s cycle.
// Contemporary reference (2022-11-20, before Archnemesis was removed):
// https://www.poewiki.net/w/index.php?title=Archnemesis_modifier&oldid=1243812
export const MONSTER_DYNAMIC_319_SOURCE = Object.freeze({
  version:'3.19',
  url:'https://www.poewiki.net/w/index.php?title=Archnemesis_modifier&oldid=1243812',
  revision:1243812,
});

const stat=id=>MONSTER_MOD_319_DATA.berserker[0].stats.find(line=>line.id===id).min/100;
const berserkerMaximum=Object.freeze({
  damagePct:stat('damage_+%'),
  attackSpeedPct:stat('attack_speed_+%'),
  castSpeedPct:stat('base_cast_speed_+%'),
  movementSpeedPct:stat('base_movement_velocity_+%'),
  damageTakenPct:stat('base_damage_taken_+%'),
  sizePct:stat('base_actor_scale_+%'),
});
const emptyBerserker=Object.freeze(Object.fromEntries(Object.keys(berserkerMaximum).map(key=>[key,0])));
const berserkerCache=new WeakMap();
const hasMod=(enemy,id)=>enemy?.monsterMods?.includes(id)===true;

export function monsterCullingImmune(enemy){return hasMod(enemy,'berserker');}

export function monsterBerserkerEffects(enemy){
  if(!hasMod(enemy,'berserker')||!(enemy.maxHp>0))return emptyBerserker;
  const hp=Math.max(0,Math.min(enemy.maxHp,enemy.hp));
  const cached=berserkerCache.get(enemy);
  if(cached?.hp===hp&&cached.maxHp===enemy.maxHp)return cached.effects;
  const lost=1-hp/enemy.maxHp;
  const effects=Object.freeze(Object.fromEntries(Object.entries(berserkerMaximum).map(([key,value])=>[key,value*lost])));
  berserkerCache.set(enemy,{hp,maxHp:enemy.maxHp,effects});
  return effects;
}

export const MONSTER_AFFINITY_319 = Object.freeze({
  order:Object.freeze(['fire','cold','lightning','physical','chaos']),
  seconds:4,
  matchingDamageTakenPct:.5,
  otherDamageTakenPct:-.9,
  elementalExtraAs:1,
  physicalDamagePct:.6,
  chaosExtraAs:.3,
});
const emptyAffinity=Object.freeze({type:null,physicalDamagePct:0,extraAs:Object.freeze({})});
const affinityEffects=Object.freeze(Object.fromEntries(MONSTER_AFFINITY_319.order.map(type=>[type,Object.freeze({
  type,
  physicalDamagePct:type==='physical'?MONSTER_AFFINITY_319.physicalDamagePct:0,
  extraAs:Object.freeze(type==='physical'?{}:{[type]:type==='chaos'?MONSTER_AFFINITY_319.chaosExtraAs:MONSTER_AFFINITY_319.elementalExtraAs}),
})])));

export function monsterElementalAffinity(enemy,now){
  if(!hasMod(enemy,'empowered-elements'))return null;
  const elapsed=Math.max(0,(Number.isFinite(now)?now:0)-(Number.isFinite(enemy.startedAt)?enemy.startedAt:0));
  return MONSTER_AFFINITY_319.order[Math.floor(elapsed/MONSTER_AFFINITY_319.seconds)%MONSTER_AFFINITY_319.order.length];
}

export function monsterAffinityEffects(enemy,now){
  const affinity=monsterElementalAffinity(enemy,now);
  return affinity?affinityEffects[affinity]:emptyAffinity;
}

// These modifiers join the same increased/reduced damage-taken pool as
// Shock, curses, etc.; callers clamp the final multiplier to zero.
export function monsterDynamicDamageTakenPct(enemy,now,type){
  const affinity=monsterElementalAffinity(enemy,now);
  return monsterBerserkerEffects(enemy).damageTakenPct+(affinity?
    affinity===type?MONSTER_AFFINITY_319.matchingDamageTakenPct:MONSTER_AFFINITY_319.otherDamageTakenPct:0);
}
