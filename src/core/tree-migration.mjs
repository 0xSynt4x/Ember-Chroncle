// 3.19 passive-tree save migration.
//
// When the tree/ascendancy/mastery data rolls back to 3.19, an older
// save may reference nodes that no longer exist, a mastery selection
// whose cluster/effect is gone, a cluster jewel in an inner socket, or
// another class's starting node. Instead of rejecting the save, those
// allocations are refunded (points are derived from the allocation
// lists, so removing an entry refunds its point) and a notice is left
// on the save (s.treeMigration319) for the UI to display once.
//
// The migration is gated on a fingerprint of the current tree data:
// saves stamped with the current fingerprint skip it and keep strict
// validation; any data change re-runs it. Running it twice is a no-op
// the second time (idempotent), and no other save data is touched.
import {TREE_NODES,CLASS_START_NODES,isOtherClassStart} from './talent-tree.mjs';
import {ASCENDANCY_TREES} from '../data/ascendancy-data.mjs';
import {MASTERY_TYPES} from '../data/pob-mastery-data.mjs';
import {ascendancyTreeFor,totalPassiveBudget} from './passive-points.mjs';
import {masteryEffect,masterySpent} from './mastery.mjs';
import {clusterSocketAllowed,clusterSpent,pruneJewels}
  from '../game/jewels.mjs';
import {connectedWithLeap} from '../game/radius-jewels.mjs';

const nodeMap=new Map(TREE_NODES.map(n=>[n.id,n]));

// Fingerprint of everything an allocation can reference. FNV-1a over
// node ids, ascendancy node ids and mastery effect ids.
export function currentTreeVersion(){
  const parts=[...TREE_NODES.map(n=>n.id),
    ...Object.values(ASCENDANCY_TREES).flatMap(tree=>tree.map(n=>n.id)),
    ...Object.values(MASTERY_TYPES).flatMap(t=>t.effects.map(e=>e.effect))];
  let hash=0x811c9dc5;
  const text=parts.join(',');
  for(let i=0;i<text.length;i++){
    hash^=text.charCodeAt(i);
    hash=Math.imul(hash,0x01000193);
  }
  return `3.19:${(hash>>>0).toString(16)}`;
}
export const TREE_VERSION=currentTreeVersion();

const ascPointsFor=level=>level>=80?8:level>=60?6:level>=40?4:level>=20?2:0;

function pruneAscendancy(raw,report){
  if(!Array.isArray(raw.ascAllocated)){
    if(raw.ascAllocated!==undefined)report.removedAscNodes.push('(invalid)');
    raw.ascAllocated=[];
    return;
  }
  const tree=ascendancyTreeFor(raw);
  const byId=new Map(tree.map(n=>[n.id,n]));
  const start=tree.find(n=>n.start);
  const kept=[];
  for(const id of raw.ascAllocated){
    const node=byId.get(id);
    if(!node||node.start||kept.includes(id)){
      report.removedAscNodes.push(id);
      continue;
    }
    kept.push(id);
  }
  // Drop nodes no longer connected to the ascendancy start, and any
  // beyond the ascendancy point cap for the character level.
  const seen=new Set(start?[start.id]:[]),queue=[...seen];
  const keptSet=new Set(kept);
  for(let i=0;i<queue.length;i++)
    for(const next of byId.get(queue[i])?.connections||[])
      if(keptSet.has(next)&&!seen.has(next)){seen.add(next);queue.push(next);}
  const cap=ascPointsFor(raw.level||1);
  raw.ascAllocated=[];
  for(const id of kept){
    if(!seen.has(id)||raw.ascAllocated.length>=cap)
      report.removedAscNodes.push(id);
    else raw.ascAllocated.push(id);
  }
}

function unsocketInnerClusters(raw,report){
  if(!raw.jewels||typeof raw.jewels!=='object')return;
  const bag=new Map((Array.isArray(raw.jewelBag)?raw.jewelBag:[])
    .map(j=>[j?.id,j]));
  for(const key of Object.keys(raw.jewels)){
    if(bag.get(raw.jewels[key])?.kind!=='cluster'
      ||clusterSocketAllowed(key))continue;
    // The jewel itself stays in the bag; only the socketing (and the
    // cluster points spent under it) is refunded.
    report.unsocketedClusterJewels++;
    delete raw.jewels[key];
    const prefix=`${key}/`;
    for(const existing of Object.keys(raw.jewels))
      if(existing===key||existing.startsWith(prefix))
        delete raw.jewels[existing];
    for(const existing of Object.keys(raw.clusterAlloc||{}))
      if(existing===key||existing.startsWith(prefix)){
        report.refundedClusterPoints+=raw.clusterAlloc[existing]?.length||0;
        delete raw.clusterAlloc[existing];
      }
  }
}

function pruneAllocated(raw,report){
  const start=CLASS_START_NODES[raw.classId];
  if(!Array.isArray(raw.allocated))return; // strict validation rejects it
  const kept=[];
  for(const id of raw.allocated){
    const node=nodeMap.get(id);
    if(!node||isOtherClassStart(node,raw.classId)||kept.includes(id)){
      if(id!==start)report.removedNodes.push(id);
      continue;
    }
    kept.push(id);
  }
  if(!kept.includes(start))kept.unshift(start);
  raw.allocated=kept;
  // Removing a node can disconnect a branch (or unsocket a leap jewel
  // that held it); prune to the connected set until stable. Every
  // pruned node refunds its point.
  for(let round=0;round<8;round++){
    const beforeCluster=clusterSpent(raw);
    pruneJewels(raw);
    report.refundedClusterPoints+=beforeCluster-clusterSpent(raw);
    if(connectedWithLeap(raw,raw.allocated))break;
    // Flood from the start, keeping every node that joins the connected
    // set (through allocated neighbours, a leap ring, or a Path of X
    // origin), mirroring connectedWithLeap.
    const keep=new Set([start]);
    let grew=true;
    while(grew){
      grew=false;
      for(const id of raw.allocated){
        if(keep.has(id))continue;
        const trial=[...keep,id];
        if(connectedWithLeap(raw,trial)){keep.add(id);grew=true;}
      }
    }
    const removed=raw.allocated.filter(id=>!keep.has(id));
    if(!removed.length)break;
    report.removedNodes.push(...removed);
    raw.allocated=raw.allocated.filter(id=>keep.has(id));
  }
}

function pruneMasteries319(raw,report){
  if(raw.masteries===undefined)return;
  if(!raw.masteries||typeof raw.masteries!=='object'
    ||Array.isArray(raw.masteries)){
    report.clearedMasteryGroups.push('(invalid)');
    raw.masteries={};
    return;
  }
  for(const group of Object.keys(raw.masteries)){
    const effect=masteryEffect(raw,group);
    if(!effect||!effect.stats){
      report.clearedMasteryGroups.push(group);
      delete raw.masteries[group];
    }
  }
}

// If the refunded budget shrank below the spend (e.g. Path of X now
// grants 2 points total instead of a double-counted 4), refund leaf
// allocations until the build fits again.
function refundOverBudget(raw,report){
  const spend=()=>raw.allocated.length-1+clusterSpent(raw)
    +masterySpent(raw);
  let guard=0;
  while(spend()>totalPassiveBudget(raw)&&guard++<512){
    const start=CLASS_START_NODES[raw.classId];
    const leaves=raw.allocated.filter(id=>id!==start
      &&connectedWithLeap(raw,raw.allocated.filter(x=>x!==id)));
    // Prefer refunding plain leaves over jewel sockets.
    const leaf=leaves.find(id=>!nodeMap.get(id)?.isJewelSocket)
      ||leaves.at(-1);
    if(leaf){
      report.removedNodes.push(leaf);
      raw.allocated=raw.allocated.filter(id=>id!==leaf);
      const beforeCluster=clusterSpent(raw);
      pruneJewels(raw);
      report.refundedClusterPoints+=beforeCluster-clusterSpent(raw);
      pruneMasteries319(raw,report);
      continue;
    }
    const masteryGroup=Object.keys(raw.masteries||{}).at(-1);
    if(masteryGroup){
      report.clearedMasteryGroups.push(masteryGroup);
      delete raw.masteries[masteryGroup];
      continue;
    }
    const clusterKey=Object.keys(raw.clusterAlloc||{})
      .find(key=>raw.clusterAlloc[key]?.length);
    if(clusterKey){
      raw.clusterAlloc[clusterKey]=raw.clusterAlloc[clusterKey].slice(0,-1);
      report.refundedClusterPoints++;
      continue;
    }
    break;
  }
}

function noticeMessage(report){
  const parts=[];
  if(report.refundedPassivePoints)
    parts.push(`退还 ${report.refundedPassivePoints} 点天赋`);
  if(report.removedAscNodes.length)
    parts.push(`退还 ${report.removedAscNodes.length} 点升华`);
  if(report.clearedMasteryGroups.length)
    parts.push(`清除 ${report.clearedMasteryGroups.length} 项失效专精`);
  if(report.unsocketedClusterJewels)
    parts.push(`${report.unsocketedClusterJewels} 颗星团珠宝已从内圈插槽取下放回仓库（星团只能镶外圈）`);
  return parts.length
    ?`天赋树已回退 3.19：${parts.join('，')}。请重新分配。`:'';
}

// Migrate `raw` in place. Returns the notice object when anything was
// refunded/cleared, otherwise null. Safe to call on every load.
export function migrateTree319(raw){
  if(!raw||typeof raw!=='object')return null;
  if(raw.passiveTreeVersion===TREE_VERSION)return null;
  const report={removedNodes:[],removedAscNodes:[],
    clearedMasteryGroups:[],unsocketedClusterJewels:0,
    refundedClusterPoints:0};
  pruneAscendancy(raw,report);
  unsocketInnerClusters(raw,report);
  pruneAllocated(raw,report);
  pruneMasteries319(raw,report);
  if(Array.isArray(raw.allocated))refundOverBudget(raw,report);
  raw.passiveTreeVersion=TREE_VERSION;
  const refundedPassivePoints=report.removedNodes.length
    +report.refundedClusterPoints+report.clearedMasteryGroups.length;
  const changed=refundedPassivePoints||report.removedAscNodes.length
    ||report.unsocketedClusterJewels;
  if(!changed)return null;
  const previous=raw.treeMigration319&&typeof raw.treeMigration319==='object'
    ?raw.treeMigration319:null;
  const notice={
    version:'3.19',
    refundedPassivePoints:(previous?.refundedPassivePoints||0)
      +refundedPassivePoints,
    refundedAscendancyPoints:(previous?.refundedAscendancyPoints||0)
      +report.removedAscNodes.length,
    clearedMasteries:(previous?.clearedMasteries||0)
      +report.clearedMasteryGroups.length,
    unsocketedClusterJewels:(previous?.unsocketedClusterJewels||0)
      +report.unsocketedClusterJewels,
    removedNodes:[...(previous?.removedNodes||[]),...report.removedNodes],
    removedAscNodes:[...(previous?.removedAscNodes||[]),
      ...report.removedAscNodes],
    clearedMasteryGroups:[...(previous?.clearedMasteryGroups||[]),
      ...report.clearedMasteryGroups],
    acknowledged:false,
  };
  notice.message=noticeMessage({...report,
    refundedPassivePoints:notice.refundedPassivePoints,
    removedAscNodes:notice.removedAscNodes,
    clearedMasteryGroups:notice.clearedMasteryGroups,
    unsocketedClusterJewels:notice.unsocketedClusterJewels});
  raw.treeMigration319=notice;
  return notice;
}
