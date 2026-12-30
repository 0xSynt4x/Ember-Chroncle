import test from 'node:test';
import assert from 'node:assert/strict';
import {CURRENCIES} from '../src/core/data.mjs';
import {isLeagueMaterialId} from '../src/game/league-panels.mjs';
import {
  LEAGUE_DROPS, LEAGUE_DROP_CATALOG, BLIGHT_OILS, REPLICA_DROP_POLICY,
  ELDRITCH_INVITATION_DROPS, leagueDropById, leagueDropChance,
  leagueDropRates, leagueDropLevelFactor, rollLeagueDrops, rollDirectDrops,
  summarizeLeagueDrops, resolveLeagueDrops, eldritchInvitationDrop,
} from '../src/game/league-drops.mjs';

// Deterministic rng over a fixed sequence; throws if over-consumed so
// tests pin exactly how many draws each path takes.
function seq(...values){
  let i=0;
  const rng=()=>{ if(i>=values.length) throw Error(`rng exhausted at ${i}`); return values[i++]; };
  rng.used=()=>i;
  return rng;
}
const approx=(a,b)=>Math.abs(a-b)<1e-12;

test('catalog covers every direct-drop family with real currency/material ids; replica stays in normal pool',()=>{
  assert.equal(LEAGUE_DROP_CATALOG,LEAGUE_DROPS);
  assert.deepEqual(LEAGUE_DROPS.map(e=>e.id),[
    'harbinger','abyss-jewel','veiled-item','temple-item','delirium-orb','oil',
    'harvest-seed','expedition-logbook','beast','metamorph-organ',
    'catalyst','timeless-map','breach-unique-normal',
    'breach-unique-upgraded','eldritch-invitation']);
  const currencyIds=new Set(CURRENCIES.map(c=>c.id));
  for(const entry of LEAGUE_DROPS){
    assert.match(entry.label,/[\u4e00-\u9fff]/);
    assert.ok(Number.isInteger(entry.minLevel)&&entry.minLevel>=1);
    assert.ok(entry.min>=1&&entry.max>=entry.min);
    if(entry.deterministic) assert.equal(entry.baseChance,0);
    else assert.ok(entry.baseChance>0&&entry.baseChance<.01);
    if(entry.kind==='currency'&&entry.currencyId)
      assert.ok(currencyIds.has(entry.currencyId)||isLeagueMaterialId(entry.currencyId),`unknown drop id ${entry.currencyId}`);
    assert.equal(leagueDropById(entry.id),entry);
  }
  assert.equal(leagueDropById('nope'),null);
  assert.ok(Object.isFrozen(LEAGUE_DROPS));
  assert.ok(Object.isFrozen(LEAGUE_DROPS[0]));
  // Replica uniques drop from the normal unique pool only: no separate
  // direct-drop entry, so they cannot be rolled twice.
  assert.equal(REPLICA_DROP_POLICY.pool,'normal-unique');
  assert.equal(REPLICA_DROP_POLICY.separateRoll,false);
  assert.match(REPLICA_DROP_POLICY.note,/普通传奇池/);
  assert.ok(!LEAGUE_DROPS.some(e=>/replica/i.test(e.id)));
  // Oils: thirteen kinds into league single stock, weights ordered.
  assert.equal(BLIGHT_OILS.length,13);
  for(const oil of BLIGHT_OILS) assert.ok(isLeagueMaterialId(oil.id),oil.id);
  for(let i=1;i<BLIGHT_OILS.length;i++){
    assert.ok(BLIGHT_OILS[i].weight<BLIGHT_OILS[i-1].weight);
    assert.ok(BLIGHT_OILS[i].minLevel>=BLIGHT_OILS[i-1].minLevel);
  }
  assert.equal(BLIGHT_OILS[0].id,'clear-oil');
  assert.equal(BLIGHT_OILS.at(-1).id,'golden-oil');
});

test('breach upgraded uniques are rarer and higher-gated than normal ones',()=>{
  const normal=leagueDropById('breach-unique-normal');
  const upgraded=leagueDropById('breach-unique-upgraded');
  assert.equal(normal.tier,'normal');assert.equal(upgraded.tier,'upgraded');
  assert.ok(upgraded.baseChance<normal.baseChance);
  assert.ok(approx(upgraded.baseChance,normal.baseChance/4));
  assert.ok(upgraded.minLevel>normal.minLevel);
  const ctx={level:83,isMap:true,mapTier:16};
  assert.ok(approx(leagueDropChance(upgraded,ctx),leagueDropChance(normal,ctx)/4));
  // Below the upgraded gate only the normal tier can drop; both map-only.
  assert.ok(leagueDropChance(normal,{level:70,isMap:true})>0);
  assert.equal(leagueDropChance(upgraded,{level:70,isMap:true}),0);
  assert.equal(leagueDropChance(normal,{level:83,isMap:false}),0);
  assert.equal(leagueDropChance(upgraded,{level:83,isMap:false}),0);
});

test('rates scale by level and map: campaign halved, level tiers and T14+ boost',()=>{
  assert.equal(leagueDropLevelFactor(null),1);
  assert.equal(leagueDropLevelFactor(67),1);
  assert.equal(leagueDropLevelFactor(68),1.1);
  assert.equal(leagueDropLevelFactor(75),1.25);
  assert.equal(leagueDropLevelFactor(83),1.5);
  // harvest-seed base .0004, minLevel 50.
  assert.equal(leagueDropChance('harvest-seed',{level:49,isMap:true}),0);
  assert.ok(approx(leagueDropChance('harvest-seed',{level:50,isMap:false}),.0002));
  assert.ok(approx(leagueDropChance('harvest-seed',{level:50,isMap:true}),.0004));
  assert.ok(approx(leagueDropChance('harvest-seed',{level:68,isMap:true}),.00044));
  assert.ok(approx(leagueDropChance('harvest-seed',{level:75,isMap:true}),.0005));
  // Level 83 in a map folds to T16, adding the T14+ ×1.25.
  assert.ok(approx(leagueDropChance('harvest-seed',{level:83,isMap:true}),.00075));
  assert.ok(approx(leagueDropChance('harvest-seed',{level:83,isMap:true,mapTier:13}),.0006));
  // Map-only families never drop in campaign, whatever the level.
  for(const id of ['veiled-item','temple-item','delirium-orb','expedition-logbook',
    'metamorph-organ','catalyst','timeless-map'])
    assert.equal(leagueDropChance(id,{level:83,isMap:false}),0,id);
  // State-shaped context: activeMap tier folds to level and implies map.
  assert.ok(approx(leagueDropChance('timeless-map',{activeMap:{tier:16}}),
    .000025*1.5*1.25));
  // Unknown level does not gate, and gets no level factor.
  assert.ok(approx(leagueDropChance('harbinger',{isMap:true}),.00015));
  assert.throws(()=>leagueDropChance('nope',{}),RangeError);
  // Rates table mirrors the per-entry chances and flags determinism.
  const rates=leagueDropRates({level:83,isMap:true,mapTier:16});
  assert.equal(rates.length,LEAGUE_DROPS.length);
  for(const rate of rates)
    assert.ok(approx(rate.chance,leagueDropChance(rate.id,{level:83,isMap:true,mapTier:16})));
  const invitation=rates.at(-1);
  assert.deepEqual([invitation.id,invitation.deterministic,invitation.eligible,invitation.chance],
    ['eldritch-invitation',true,false,0]);
});

test('roll is deterministic: catalog order, independent entries, exact rng consumption',()=>{
  const ctx={level:83,isMap:true,mapTier:16};
  // All-zero draws hit every eligible entry (14; invitation is
  // deterministic and skipped). Extra draws: count for oil/seed/beast/
  // catalyst plus the oil variant pick = 19 total.
  const rng=seq(...Array(19).fill(0));
  const drops=rollLeagueDrops(ctx,rng);
  assert.equal(rng.used(),19);
  assert.deepEqual(drops.map(d=>d.id),LEAGUE_DROPS.slice(0,-1).map(e=>e.id));
  const byId=Object.fromEntries(drops.map(d=>[d.id,d]));
  assert.equal(byId.harbinger.currencyId,'harbinger');
  assert.equal(byId['abyss-jewel'].kind,'abyss-jewel');
  assert.equal(byId['veiled-item'].kind,'veiled-item');
  assert.equal(byId['temple-item'].kind,'temple-item');
  assert.equal(byId.oil.currencyId,'clear-oil');
  assert.equal(byId.oil.variantLabel,'清澈油');
  assert.equal(byId['timeless-map'].currencyId,'timeless-map');
  assert.equal(byId['breach-unique-normal'].tier,'normal');
  assert.equal(byId['breach-unique-upgraded'].tier,'upgraded');
  for(const drop of drops){
    assert.ok(drop.count>=1);
    assert.ok(approx(drop.chance,leagueDropChance(drop.id,ctx)));
  }
  // Same sequence, same result.
  assert.deepEqual(rollLeagueDrops(ctx,seq(...Array(19).fill(0))),drops);
  // All-high draws miss everything, one draw per eligible entry.
  const miss=seq(...Array(14).fill(.999));
  assert.deepEqual(rollLeagueDrops(ctx,miss),[]);
  assert.equal(miss.used(),14);
  assert.equal(rollDirectDrops,rollLeagueDrops);
});

test('campaign roll only includes campaign-eligible families; counts roll in range',()=>{
  // Level 50 campaign: abyss-jewel, oil, harvest-seed, beast eligible.
  const rng=seq(0, 0,0,0, 0,0, 0,0);
  const drops=rollLeagueDrops({level:50,isMap:false},rng);
  assert.equal(rng.used(),8);
  assert.deepEqual(drops.map(d=>d.id),
    ['abyss-jewel','oil','harvest-seed','beast']);
  // Count ceiling: seed 1-3 and beast 1-2 at draw just below 1.
  const maxed=rollLeagueDrops({level:50,only:['harvest-seed','beast']},
    seq(0,.999,0,.999));
  assert.deepEqual(maxed.map(d=>d.count),[3,2]);
  // Ineligible entries consume no rng at all.
  assert.deepEqual(rollLeagueDrops({level:1,isMap:false},seq()),[]);
  assert.deepEqual(rollLeagueDrops({only:[]},seq()),[]);
});

test('oil variant is weighted and level-gated',()=>{
  const ctx={level:83,isMap:true,only:['oil'],chances:{oil:1}};
  // Variant draw near 1 lands on the rarest oil (golden, weight 2/3357).
  const golden=rollLeagueDrops(ctx,seq(0,0,.9999));
  assert.equal(golden[0].currencyId,'golden-oil');
  assert.equal(golden[0].variantLabel,'黄金油');
  // At level 20 only clear oil is in the pool, any variant draw gives it.
  const low=rollLeagueDrops({level:20,only:['oil'],chances:{oil:1}},seq(0,.999,.999));
  assert.equal(low[0].currencyId,'clear-oil');
  assert.equal(low[0].count,2);
  // Mid level cannot roll high oils: level 50 pool ends at verdant.
  const mid=rollLeagueDrops({level:50,only:['oil'],chances:{oil:1}},seq(0,0,.9999));
  assert.equal(mid[0].currencyId,'verdant-oil');
});

test('only/exclude, overrides and multiplier reshape odds without breaking determinism',()=>{
  const ctx={level:83,isMap:true};
  assert.deepEqual(rollLeagueDrops({...ctx,chanceMultiplier:0},seq()),[]);
  // Override replaces the computed chance (no level/map factors on top).
  assert.ok(approx(leagueDropChance('catalyst',{...ctx,chances:{catalyst:.5}}),.5));
  assert.ok(approx(leagueDropChance('catalyst',
    {...ctx,chances:{catalyst:.5},chanceMultiplier:.5}),.25));
  assert.equal(leagueDropChance('catalyst',{...ctx,chanceMultiplier:1e9}),1);
  const hit=rollLeagueDrops({...ctx,only:['catalyst'],chances:{catalyst:.5}},seq(.49,0));
  assert.equal(hit[0].id,'catalyst');
  assert.deepEqual(rollLeagueDrops({...ctx,only:['catalyst'],chances:{catalyst:.5}},seq(.5)),[]);
  const excluded=rollLeagueDrops({...ctx,exclude:['harbinger','abyss-jewel'],
    only:['harbinger','abyss-jewel','veiled-item']},seq(0));
  assert.deepEqual(excluded.map(d=>d.id),['veiled-item']);
});

test('summarize aggregates currency, keeps item drops, rejects malformed data',()=>{
  const drops=rollLeagueDrops({level:83,isMap:true,mapTier:16},
    seq(...Array(19).fill(0)));
  const before=structuredClone(drops);
  const result=summarizeLeagueDrops(drops);
  assert.equal(result.ok,true);
  assert.equal(result.currency.harbinger,1);
  assert.equal(result.currency['clear-oil'],1);
  assert.equal(result.currency['timeless-map'],1);
  assert.deepEqual(result.items.map(d=>d.id),
    ['abyss-jewel','veiled-item','temple-item','breach-unique-normal','breach-unique-upgraded']);
  assert.equal(result.total,drops.reduce((sum,d)=>sum+d.count,0));
  assert.match(result.message,/赛季直掉/);
  assert.deepEqual(drops,before,'input not mutated');
  assert.equal(resolveLeagueDrops,summarizeLeagueDrops);
  const empty=summarizeLeagueDrops([]);
  assert.deepEqual([empty.ok,empty.total,empty.currency,empty.items],[true,0,{},[]]);
  for(const bad of [null,'x',[{id:'nope',count:1}],[{id:'beast',count:0}],
    [{id:'beast',kind:'currency',count:1}]]){
    const failed=summarizeLeagueDrops(bad);
    assert.equal(failed.ok,false,JSON.stringify(bad));
    assert.deepEqual(failed.currency,{});
  }
});

test('eldritch invitation is a deterministic 14/28 milestone, not a chance roll',()=>{
  assert.deepEqual(ELDRITCH_INVITATION_DROPS.map(e=>e.id),
    ['polaric','incandescent','writhing','screaming']);
  const at=(influence,progress,extra={})=>
    eldritchInvitationDrop({influence,progress,mapTier:14,...extra});
  assert.equal(at('exarch',13),null);
  assert.deepEqual(at('exarch',14),{kind:'invitation',id:'polaric',label:'极地请柬',
    influence:'exarch',bossId:'black-star',dropsAt:14,count:1});
  assert.equal(at('exarch',28).id,'incandescent');
  assert.equal(at('eater',14).id,'writhing');
  assert.equal(at('eater',28).id,'screaming');
  // Cumulative counts wrap per 28-map cycle; aliases resolve.
  assert.equal(at('red',42).id,'polaric');
  assert.equal(at('灭界者',56).id,'screaming');
  assert.equal(at('exarch',0),null);
  assert.equal(at('exarch',15),null);
  // Below T14 or outside maps the milestone does not count.
  assert.equal(eldritchInvitationDrop({influence:'exarch',progress:14,mapTier:13}),null);
  assert.equal(eldritchInvitationDrop({influence:'exarch',progress:14,isMap:false}),null);
  assert.equal(eldritchInvitationDrop({influence:'exarch',mapBossKills:28}).id,'incandescent');
  assert.throws(()=>eldritchInvitationDrop({influence:'green',progress:14}),RangeError);
  assert.throws(()=>eldritchInvitationDrop({influence:'exarch',progress:-1}),RangeError);
});

test('invalid rng and context values throw instead of silently skewing odds',()=>{
  assert.throws(()=>rollLeagueDrops({},null),TypeError);
  assert.throws(()=>rollLeagueDrops({},'rng'),TypeError);
  assert.throws(()=>rollLeagueDrops({level:83,isMap:true},()=>1),RangeError);
  assert.throws(()=>rollLeagueDrops({level:83,isMap:true},()=>NaN),RangeError);
  assert.throws(()=>rollLeagueDrops(42,seq(0)),TypeError);
  assert.throws(()=>rollLeagueDrops({level:-1},seq(0)),RangeError);
  assert.throws(()=>rollLeagueDrops({mapTier:-1},seq(0)),RangeError);
  assert.throws(()=>rollLeagueDrops({chanceMultiplier:-1},seq(0)),RangeError);
  assert.throws(()=>rollLeagueDrops({chances:{beast:1.5}},seq(0)),RangeError);
});

test('harbinger drops from the league table only, not the currency pool',()=>{
  // Single判定: currency-pool rate is zero, league direct drop is the source.
  assert.equal(CURRENCIES.find(c=>c.id==='harbinger').rate,0);
  assert.ok(leagueDropById('harbinger').baseChance>0);
});
