// Single sell-eligibility judgement shared by preview, execution,
// bulk sell, staged sell window, vendor-recipe pools, auto-sell and
// UI disabling, so the same piece can never preview as sellable and
// then refuse (or the reverse).
import {hasSocketedGems} from './socket-layout.mjs';

// source: 'inventory' | 'flaskBag' | 'stash' | 'equipment' |
// 'flask-equipped' | undefined (source-agnostic checks such as
// auto-sell and recipe pools only test lock/socket).
export function sellBlockReason(item,{source,equipped=false}={}){
  if(!item)return 'missing';
  if(source==='stash')return 'stash';
  if(source==='equipment'||equipped)return 'equipped';
  if(source==='flask-equipped')return 'flask-equipped';
  if(item.protected===true)return 'protected';
  if(hasSocketedGems(item))return 'socketed';
  return null;
}

export const canSellItem=(item,options)=>sellBlockReason(item,options)===null;

export function sellBlockMessage(item,reason){
  const name=item?.name||'这件物品';
  switch(reason){
    case 'stash':return `${name} 在仓库里，先取出到行囊再出售。`;
    case 'equipped':return `${name} 已装备，先卸下再出售。`;
    case 'flask-equipped':return `${name} 已装配，先卸下再出售。`;
    case 'protected':return `${name} 已锁定，解锁后才能出售。`;
    case 'socketed':return `${name} 镶有宝石，先卸下宝石才能出售。`;
    default:return '找不到这件物品。';
  }
}
