// Single currency wallet: every credit/debit of state.currency goes
// through here so shard merging (20 -> 1), balance checks and atomic
// multi-currency payment cannot drift between shop, bench, corruption,
// vendor recipes, drops and league rewards.
import {SHARD_ORBS} from '../data/currency-data.mjs';

const entriesOf=(amounts,count)=>{
  if(typeof amounts==='string')return [[amounts,count??1]];
  return Object.entries(amounts||{});
};
const validAmount=n=>Number.isSafeInteger(n)&&n>=0;
function normalized(amounts,count){
  const entries=entriesOf(amounts,count);
  if(entries.some(([id,n])=>typeof id!=='string'||!id||!validAmount(n)))
    return null;
  return entries.filter(([,n])=>n>0);
}

export const currencyBalance=(s,id)=>s?.currency?.[id]||0;
export const totalCurrency=s=>Object.values(s?.currency||{})
  .reduce((sum,n)=>sum+(Number.isFinite(n)?n:0),0);

export function canAffordCurrency(s,amounts,count){
  const entries=normalized(amounts,count);
  return !!entries&&entries.every(([id,n])=>currencyBalance(s,id)>=n);
}

// Atomic debit: validate the whole cost first; on any shortfall or
// malformed amount nothing is deducted and balances never go negative.
export function spendCurrency(s,amounts,count){
  const entries=normalized(amounts,count);
  if(!entries||!s?.currency)return false;
  if(!entries.every(([id,n])=>currencyBalance(s,id)>=n))return false;
  for(const [id,n] of entries)s.currency[id]-=n;
  return true;
}

// Merge every shard stack at 20 -> 1 whole orb. Returns the merged
// amounts so callers can report what actually landed.
export function mergeCurrencyShards(s){
  const merged={};
  if(!s?.currency)return merged;
  for(const [shard,orb] of Object.entries(SHARD_ORBS)){
    const whole=Math.floor((s.currency[shard]||0)/20);
    if(!whole)continue;
    s.currency[shard]-=whole*20;
    s.currency[orb]=(s.currency[orb]||0)+whole;
    merged[shard]=(merged[shard]||0)-whole*20;
    merged[orb]=(merged[orb]||0)+whole;
  }
  return merged;
}

// Credit gains and merge shards. Returns received amounts after
// merging (shards consumed by merging are removed, orbs added).
// Callers that must distinguish currency from league materials check
// membership before crediting (see engine grantDrop).
export function grantCurrency(s,amounts,count){
  const entries=normalized(amounts,count);
  const received={};
  if(!entries||!s)return received;
  s.currency??={};
  for(const [id,n] of entries){
    s.currency[id]=(s.currency[id]||0)+n;
    received[id]=(received[id]||0)+n;
  }
  for(const [id,n] of Object.entries(mergeCurrencyShards(s))){
    received[id]=(received[id]||0)+n;
    if(received[id]<=0)delete received[id];
  }
  return received;
}
