import {SLOTS,ZONES,ACT_FINAL_ZONES} from '../core/data.mjs';
import {CLASS_RULES,WEAPON_TYPES} from '../core/class-rules.mjs';
import {effectiveBagLimit} from '../items/grid-layout.mjs';

// Each campaign boss pays one local mark, including the first kill. Online
// and offline share these counters; maps and expeditions grant no marks.
const markCostFor=id=>{const act=ZONES[id]?.act||1;return act<=3?4:act<=7?8:12;};
export function ensureBounties(s){
  if(s.bounties===undefined)s.bounties=ZONES.map(()=>({firstClaimed:false,redeemed:0}));
  const records=s.bounties;
  if(!Array.isArray(records)||records.length!==ZONES.length||ZONES.some(({id})=>{
    const entry=records[id];
    return !entry||typeof entry.firstClaimed!=='boolean'||(entry.firstClaimed&&!s.bosses[id])||
      !Number.isSafeInteger(entry.redeemed)||entry.redeemed<0||entry.redeemed*markCostFor(id)>s.bosses[id];
  }))throw Error('悬赏领取记录无效。');
  return records;
}

export function bountyOptions(s){
  const limit=effectiveBagLimit(s),full=s.inventory.length>=limit;
  return ACT_FINAL_ZONES.map(id=>ZONES[id]).map(({id:zoneId,name,boss,level})=>{
    const {firstClaimed=false,redeemed=0}=s.bounties?.[zoneId]??{};
    const bosses=s.bosses[zoneId],unlocked=bosses>0,markCost=markCostFor(zoneId);
    const marks=bosses-redeemed*markCost;
    // Match the normal equip window; changing the selected map/rift cannot
    // turn stockpiled marks into gear from an area the player never cleared.
    const rarity=(ZONES[zoneId].act<=3)?'magic':'rare',itemLevel=Math.min(level+2,s.level+8);
    const repeatCount=Math.max(0,Math.min(Math.floor(marks/markCost),limit-s.inventory.length));
    return {zoneId,name,boss,level,bosses,unlocked,firstClaimed,marks,markCost,rarity,itemLevel,full,
      canFirst:unlocked&&!firstClaimed&&!full,repeatCount,canRepeat:repeatCount>0};
  });
}

const reject=message=>({ok:false,message});
export function claimBounty(s,p,generateItem){
  const {zoneId,kind,slot}=p??{};
  if(!Number.isInteger(zoneId)||!ZONES[zoneId]||!['first','repeat'].includes(kind))return reject('悬赏区域或领取方式无效。');
  if(!SLOTS.some(({id})=>id===slot))return reject('请选择有效的装备部位。');
  let weaponType=p.weaponType;
  if(slot==='weapon'){
    const equipped=s.equipment.weapon?.weaponType;
    if(weaponType===undefined)weaponType=equipped??CLASS_RULES[s.classId].weapon;
    if(!WEAPON_TYPES[weaponType])return reject('请选择有效的武器类别。');
  }else if(weaponType!==undefined)return reject('只有主手可以指定武器类型。');

  const offer=bountyOptions(s).find(o=>o.zoneId===zoneId),first=kind==='first';if(!offer)return reject('悬赏区域无效。');
  if(!offer.unlocked)return reject(`先击败${offer.name}的${offer.boss}。`);
  if(first&&offer.firstClaimed)return reject('本区的首通奖励已领取。');
  if(!first&&offer.marks<offer.markCost)return reject(`还差 ${offer.markCost-offer.marks} 枚${offer.name}印记。`);
  if(offer.full)return reject('行囊已满，请先腾出一个位置。');

  // Roll on a private deterministic stream, reserving a normal item ID only
  // on success. Manual rewards never enter automatic salvage or drop counts.
  const roll={seed:(s.seed^Math.imul(s.sequence+1,0x9e3779b9))>>>0||1,sequence:s.sequence};
  const item=generateItem(roll,offer.itemLevel,offer.rarity,slot,weaponType);
  item.drop=false;
  const record=ensureBounties(s)[zoneId];
  if(first)record.firstClaimed=true;
  else record.redeemed++;
  s.sequence=roll.sequence;
  s.inventory.push(item);
  const cost=first?'首通奖励':`悬赏兑换（${offer.markCost} 枚印记）`;
  const remaining=offer.marks-(first?0:offer.markCost);
  return {ok:true,message:`${offer.name}${cost}：获得 ${item.name}（物等 ${item.level}）。本区剩余 ${remaining} 枚印记。`};
}
