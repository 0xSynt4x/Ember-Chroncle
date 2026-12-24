import {generateItem,perform} from '../src/core/engine.mjs';
import {SUPPORTS} from '../src/core/data.mjs';
import {TREE_NODES,shortestTalentRoute} from '../src/core/talent-tree.mjs';
import {socketLayoutWithMainLink} from './socket-fixtures.mjs';
import {equippedGemGroups} from '../src/skills/gem-loadout.mjs';

export function grantMechanicGem(s,type,id){
  const gem=SUPPORTS.find(item=>item.mechanic?.type===type&&item.mechanic.id===id);
  if(!gem)throw new Error(`No mechanic support for ${type}:${id}`);
  s.level=Math.max(s.level,gem.unlockLevel);
  if(!s.equipment.body)s.equipment.body=generateItem(s,1,'normal','body');
  if(!s.equipment.body.sockets)s.equipment.body.sockets=socketLayoutWithMainLink(Array(6).fill('白'));
  s.socketSlot='body';
  let group=equippedGemGroups(s).find(candidate=>candidate.equipmentSlot==='body'&&candidate.active.length);
  if(!group){
    const active=equippedGemGroups(s).flatMap(candidate=>candidate.active)[0];
    if(!active)throw new Error('No active gem instance to link mechanic support to');
    const moved=perform(s,'gem-socket',{slot:'body',index:0,id:active.instance.id});
    if(!moved.ok)throw new Error('Could not move active gem to body sockets: '+moved.message);
    group=equippedGemGroups(s).find(candidate=>candidate.equipmentSlot==='body'&&candidate.active.length);
  }
  if(group.supports.some(member=>member.definition?.id===gem.id))return gem.id;
  const result=perform(s,'support',{id:gem.id});
  if(!result.ok)throw new Error(`${gem.id}: ${result.message}`);
  return gem.id;
}

export function grantMechanicTalent(s,effect){
  const node=TREE_NODES.find(item=>item.effect===effect||item.passiveEffects?.includes(effect));
  if(!node)throw new Error(`No mechanic talent for ${effect}`);
  if(s.allocated.includes(node.id))return node.id;
  const route=shortestTalentRoute(s.allocated,s.classId,node.id);
  s.level=Math.max(s.level,s.allocated.length+route.length);
  const result=perform(s,'allocate-path',{nodeId:node.id});
  if(!result.ok)throw new Error(`${node.id}: ${result.message}`);
  return node.id;
}

