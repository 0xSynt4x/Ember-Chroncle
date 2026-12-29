import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {CLASS_START_NODES} from './talent-tree.mjs';
import {ZONES} from './data.mjs';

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
export {CAMPAIGN_QUEST_PASSIVE_REWARDS,CAMPAIGN_PASSIVE_QUESTS} from '../game/campaign-rewards.mjs';
import {CAMPAIGN_PASSIVE_QUESTS} from '../game/campaign-rewards.mjs';
// 任务节点 -> 点数：按章+区域英文名对位（同名区域跨章不串）。
const QUEST_POINTS_BY_ZONE=new Map();
for(const q of CAMPAIGN_PASSIVE_QUESTS){const zone=ZONES.find(z=>z.act===q.act&&z.en===q.areaEn);if(!zone)throw Error('剧情天赋点节点不存在：'+q.act+' '+q.areaEn);QUEST_POINTS_BY_ZONE.set(zone.id,(QUEST_POINTS_BY_ZONE.get(zone.id)||0)+q.points);}
export const campaignQuestPointsForZone=zoneId=>QUEST_POINTS_BY_ZONE.get(zoneId)||0;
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
// Passive points granted by one ascendancy node: the single source is
// the original "Grants N Passive Skill Points" line. Path of X also
// carries "Can Allocate Passives from ..." (virtual origin above), which
// grants no points by itself; the original total is exactly +2.
export function ascNodePassivePoints(node){
  for(const line of nodeLines(node)){
    const m=String(line).match(/^Grants (\d+) Passive Skill Points?$/);
    if(m)return Number(m[1]);
  }
  return 0;
}

export function totalPassiveBudget(s){
  // 通节点当时结算：预算由已通任务节点推导，已通自动补发、重复不重复。
  let campaignRewards=0;
  for(const [zoneId,points] of QUEST_POINTS_BY_ZONE)
    if(s.bosses?.[zoneId]>0)campaignRewards+=points;
  const banditReward=s.bandit==='killAll'?DEFAULT_BANDIT_PASSIVE_REWARD:0;
  let ascBonus=0;
  const tree=ascendancyTreeFor(s);
  for(const id of s.ascAllocated||[]){
    const node=tree.find(n=>n.id===id);
    if(node)ascBonus+=ascNodePassivePoints(node);
  }
  return Math.max(0,s.level-1)+campaignRewards+banditReward+ascBonus;
}
