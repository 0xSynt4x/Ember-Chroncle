import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRng, leagueEntryEligible, parseLeagueContext, rollLeagueCount,
} from '../src/game/league-context.mjs';
import {leagueDropChance} from '../src/game/league-drops.mjs';
import {rollEncounter} from '../src/game/league-encounters.mjs';

// 赛季直掉/遭遇共用上下文框架（league-context）收口回归：
// isMap 三态解析只有一份，两边缺省语义各自保留——直掉缺省按剧情区
// （mapOnly 不掉、几率折算），遭遇缺省不排除 mapOnly。

test('parseLeagueContext: isMap 三态与等级/mapTier 折算',()=>{
  assert.equal(parseLeagueContext({}).isMap,null);
  assert.equal(parseLeagueContext(null).isMap,null);
  assert.equal(parseLeagueContext({isMap:true}).isMap,true);
  assert.equal(parseLeagueContext({inMap:false}).isMap,false);
  assert.equal(parseLeagueContext({activeMap:{tier:5}}).isMap,true);
  assert.equal(parseLeagueContext({activeMap:{tier:5}}).level,72);
  assert.equal(parseLeagueContext({level:83,isMap:true}).mapTier,16);
  assert.equal(parseLeagueContext({level:83}).mapTier,null);
  assert.equal(parseLeagueContext({areaLevel:70.9}).level,70);
  assert.throws(()=>parseLeagueContext([]),TypeError);
  assert.throws(()=>parseLeagueContext({level:-1}),RangeError);
  assert.throws(()=>parseLeagueContext({mapTier:-1}),RangeError);
  assert.throws(()=>parseLeagueContext({chances:{oil:2}}),RangeError);
});

test('直掉缺省 isMap 按剧情区，遭遇缺省不排除 mapOnly（既有口径不变）',()=>{
  // veiled-item 为 mapOnly：缺省与明确 false 都不掉，地图内才掉。
  assert.equal(leagueDropChance('veiled-item',{level:83}),0);
  assert.equal(leagueDropChance('veiled-item',{level:83,isMap:false}),0);
  assert.ok(leagueDropChance('veiled-item',{level:83,isMap:true})>0);
  // harvest-seed 非 mapOnly：缺省按剧情区折算（地图内的一半）。
  const campaign=leagueDropChance('harvest-seed',{level:50});
  const inMap=leagueDropChance('harvest-seed',{level:50,isMap:true});
  assert.ok(Math.abs(campaign*2-inMap)<1e-12);
  // legion 为 mapOnly 遭遇：缺省照常入池（only 限定后必出），
  // 明确 false 时池空不消耗 rng 直接 null。
  const seq=values=>{let i=0;const rng=()=>values[i++];rng.used=()=>i;return rng;};
  const rng=seq([0,...Array(10).fill(0)]);
  assert.equal(rollEncounter({level:83,only:['legion']},rng)?.id,'legion');
  const rng2=seq([]);
  assert.equal(rollEncounter({level:83,only:['legion'],isMap:false},rng2),null);
  assert.equal(rng2.used(),0);
});

test('leagueEntryEligible / rollLeagueCount / checkRng 共用口径',()=>{
  const ctx=parseLeagueContext({level:50,exclude:['b']});
  const entry={id:'a',minLevel:40,mapOnly:true};
  assert.equal(leagueEntryEligible(entry,ctx),true); // isMap null 不排除
  assert.equal(leagueEntryEligible({...entry,deterministic:true},ctx),false);
  assert.equal(leagueEntryEligible({...entry,id:'b'},ctx),false);
  assert.equal(leagueEntryEligible({...entry,minLevel:60},ctx),false);
  assert.equal(leagueEntryEligible(entry,
    parseLeagueContext({level:50,isMap:false})),false);
  // 数量区间 min==max 不消耗 rng，min<max 消耗 1 次。
  let used=0; const rng=()=>{used++;return .99;};
  assert.equal(rollLeagueCount({min:2,max:2},rng),2);
  assert.equal(used,0);
  assert.equal(rollLeagueCount({min:1,max:3},rng),3);
  assert.equal(used,1);
  assert.throws(()=>checkRng('rng'),TypeError);
  assert.equal(checkRng(rng),rng);
});
