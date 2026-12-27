import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {ascNodeExtraStats} from '../game/ascendancy-effects.mjs';
import {CLASS_START_NODES} from './talent-tree.mjs';

// Ascendancy id -> PoB tree name. Scion's custom branches share the
// Ascendant tree (original Path of X notables live there).
export const ASC_POB_NAME={juggernaut:'Juggernaut',berserker:'Berserker',
  chieftain:'Chieftain',deadeye:'Deadeye',raider:'Raider',
  pathfinder:'Pathfinder',elementalist:'Elementalist',occultist:'Occultist',
  necromancer:'Necromancer',slayer:'Slayer',gladiator:'Gladiator',
  champion:'Champion',inquisitor:'Inquisitor',hierophant:'Hierophant',
  guardian:'Guardian',assassin:'Assassin',saboteur:'Saboteur',
  trickster:'Trickster',ascendant:'Ascendant',wanderer:'Ascendant',
  fateweaver:'Ascendant'};
export const ascendancyTreeFor=s=>ASCENDANCY_TREES[ASC_POB_NAME[s?.ascendancy]]||[];
export const CAMPAIGN_QUEST_PASSIVE_REWARDS=Object.freeze([2,2,2,1,2,3,3,3,2,3]);
export const DEFAULT_BANDIT_PASSIVE_REWARD=1;

// Original class names in "Path of the X" / "Can Allocate Passives from
// the X's starting point" lines -> local class ids.
const PATH_CLASS={Marauder:'warrior',Ranger:'ranger',Witch:'witch',
  Duelist:'duelist',Templar:'templar',Shadow:'shadow',Scion:'scion'};
const nodeLines=node=>[...(node?.unsupported||[]),
  ...(node?.lines||[]),node?.description||''];
// The class whose starting point this ascendancy node opens, if any.
// Read from the node's own lines/name so regenerated ascendancy data
// keeps working without a fixed node-id list.
export function pathOriginClass(node){
  for(const line of nodeLines(node)){
    const m=String(line).match(
      /Can Allocate Passives from the (\w+)'s starting point/);
    if(m&&PATH_CLASS[m[1]])return PATH_CLASS[m[1]];
  }
  const m=String(node?.pobName||node?.name||'').match(/^Path of the (\w+)$/);
  return m?PATH_CLASS[m[1]]||null:null;
}
// Virtual starting points granted by allocated Path of X notables: the
// player may allocate passives adjacent to that class's start without a
// connecting path, but never allocates/traverses the start node itself.
export function pathOriginStartIds(s){
  const tree=ascendancyTreeFor(s),origins=[];
  for(const id of s?.ascAllocated||[]){
    const node=tree.find(n=>n.id===id);
    const cls=node&&pathOriginClass(node);
    const start=cls&&CLASS_START_NODES[cls];
    if(start&&start!==CLASS_START_NODES[s.classId]&&!origins.includes(start))
      origins.push(start);
  }
  return origins;
}
// Passive points granted by one ascendancy node. Path of X carries both
// "Can Allocate Passives from ..." and "Grants 2 Passive Skill Points";
// the original grants 2 points total, so an explicit Grants line is the
// whole bonus and must not stack with any mapping of the allocate line.
export function ascNodePassivePoints(node){
  for(const line of nodeLines(node)){
    const m=String(line).match(/^Grants (\d+) Passive Skill Points?$/);
    if(m)return Number(m[1]);
  }
  return ascNodeExtraStats(node).stats.passivePointsBonus||0;
}

export function totalPassiveBudget(s){
  const campaignRewards=CAMPAIGN_QUEST_PASSIVE_REWARDS.reduce((total,points,zone)=>
    total+(s.bosses?.[zone]>0?points:0),0);
  // The build assumes the default Act 2 choice to kill all bandit groups.
  const banditReward=s.bosses?.[1]>0?DEFAULT_BANDIT_PASSIVE_REWARD:0;
  let ascBonus=0;
  const tree=ascendancyTreeFor(s);
  for(const id of s.ascAllocated||[]){
    const node=tree.find(n=>n.id===id);
    if(node)ascBonus+=ascNodePassivePoints(node);
  }
  return Math.max(0,s.level-1)+campaignRewards+banditReward+ascBonus;
}
