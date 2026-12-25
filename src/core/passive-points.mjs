import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {ascNodeExtraStats} from '../game/ascendancy-effects.mjs';
const ASC_POB={ascendant:'Ascendant',wanderer:'Ascendant',fateweaver:'Ascendant'};
export const CAMPAIGN_QUEST_PASSIVE_REWARDS=Object.freeze([2,2,2,1,2,3,3,3,2,3]);
export const DEFAULT_BANDIT_PASSIVE_REWARD=1;

export function totalPassiveBudget(s){
  const campaignRewards=CAMPAIGN_QUEST_PASSIVE_REWARDS.reduce((total,points,zone)=>
    total+(s.bosses?.[zone]>0?points:0),0);
  // The build assumes the default Act 2 choice to kill all bandit groups.
  const banditReward=s.bosses?.[1]>0?DEFAULT_BANDIT_PASSIVE_REWARD:0;
  let ascBonus=0;
  const tree=ASCENDANCY_TREES[ASC_POB[s.ascendancy]]||[];
  for(const id of s.ascAllocated||[]){
    const node=tree.find(n=>n.id===id);
    if(node)ascBonus+=ascNodeExtraStats(node).stats.passivePointsBonus||0;
  }
  return Math.max(0,s.level-1)+campaignRewards+banditReward+ascBonus;
}
