import test from 'node:test';
import assert from 'node:assert/strict';
import {MASTERY_TYPES} from '../src/data/pob-mastery-data.mjs';
import {MASTERY_EFFECT_OVERRIDES,MASTERY_UNIMPLEMENTED}
  from '../src/game/mastery-effects.mjs';
import {masteryClusters,masteryTypes,masterySelectable,masteryStats}
  from '../src/core/mastery.mjs';
import {inflictPlayerImpale} from '../src/skills/marks.mjs';
import {paySkillCost} from '../src/combat/survival.mjs';
import {resolveGemLevel} from '../src/skills/gem-levels.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {pobActiveEncounter} from '../src/skills/pob-active-damage.mjs';

const rawEffects=Object.values(MASTERY_TYPES).flatMap(t=>t.effects);
const resolvedEffects=Object.values(masteryTypes()).flatMap(t=>t.effects);

test('专精全量：223 未结算中 211 实装可选、12 未实装标注原因',()=>{
  assert.equal(Object.keys(MASTERY_TYPES).length,55);
  assert.equal(rawEffects.length,302);
  // 原数据未结算 = 无 stats 者（其中 14 条带 conditions、212 条带
  // unsupported），共 223；原可选 79 条均有 stats。
  const unsettledIds=new Set(rawEffects
    .filter(e=>!e.stats)
    .map(e=>e.effect));
  assert.equal(unsettledIds.size,216,'223 原未结算 - 4 限定范围批 - 3 压倒/远距暴击批已给 stats');
  const overrideIds=new Set(Object.keys(MASTERY_EFFECT_OVERRIDES).map(Number));
  const unimplementedIds=new Set(Object.keys(MASTERY_UNIMPLEMENTED).map(Number));
  assert.equal(overrideIds.size,211);
  assert.equal(unimplementedIds.size,12);
  for(const id of overrideIds)
    assert.ok(!unimplementedIds.has(id),`${id} 不能既实装又未实装`);
  for(const id of unimplementedIds)assert.ok(unsettledIds.has(id));
  assert.equal([...overrideIds].filter(id=>unsettledIds.has(id)).length+unimplementedIds.size,unsettledIds.size);
  const selectable=resolvedEffects.filter(masterySelectable);
  assert.equal(selectable.length,290,'86 数据可选 + 204 override 实装');
  for(const effect of resolvedEffects){
    if(unimplementedIds.has(effect.effect)){
      assert.equal(masterySelectable(effect),false);
      assert.match(effect.text,/未实装：/);
      assert.ok(MASTERY_UNIMPLEMENTED[effect.effect].reason.length>4);
    }else{
      assert.ok(masterySelectable(effect),`${effect.effect} 应可选`);
      assert.match(effect.text,/[\u4e00-\u9fff]/,`${effect.effect} 文案应中文`);
      assert.doesNotMatch(effect.text,/未结算|暂无实际效果/);
      assert.doesNotMatch(effect.text,/[A-Za-z]{4,}( [A-Za-z]{2,}){2,}/,
        `${effect.effect} 不应残留英文整句：${effect.text}`);
    }
  }
});

test('55 类专精每类抽样至少一个效果能结算出数值',()=>{
  const clusters=masteryClusters();
  const skill={id:'test',tags:['攻击','法术','近战','投射物','范围','火焰',
    '冰霜','闪电','混沌','物理','召唤','图腾','陷阱','地雷','烙印','诅咒',
    '战吼','光环','捷','旗帜','连接','反击','持续','异常','弓','魔杖']};
  for(const [type,definition] of Object.entries(masteryTypes())){
    const cluster=clusters.find(c=>c.type===type);
    assert.ok(cluster,`${type} 应有专精簇`);
    let settled=false;
    for(const effect of definition.effects.filter(masterySelectable)){
      const s={
        allocated:cluster.notables.map(n=>n.id),
        masteries:{[cluster.group]:effect.effect},
        equipment:{weapon:null,offhand:null},
        elapsed:100,stance:'blood',playerHp:500,barrier:100,
        recent:new Proxy({},{get:()=>99}),
        charges:{enabled:true,
          cap:{frenzy:3,power:3,endurance:3},
          stacks:{frenzy:[1,1,1],power:[1,1,1],endurance:[1,1,1]}},
        enemy:{hp:1000,maxHp:1000,isBoss:true,rarity:'rare',
          pack:{size:6,alive:6,leaderAlive:true},
          ailments:Array.from({length:5},()=>({kind:'poison',rate:1,remaining:2})),
          curseGems:{},chillTime:1,shockTime:1},
      };
      const stats=masteryStats(s,skill,{});
      if(Object.values(stats).some(v=>typeof v==='number'&&v!==0)){
        settled=true;break;
      }
    }
    assert.ok(settled,`${type}（${definition.name}）抽样应结算出数值`);
  }
});

test('穿刺免疫：impaleImmune 时不施加玩家穿刺',()=>{
  const immune={playerImpales:[]};
  assert.equal(inflictPlayerImpale(immune,{impaleImmune:1},100,1,()=>0),false);
  assert.equal(immune.playerImpales.length,0);
  const normal={playerImpales:[]};
  assert.equal(inflictPlayerImpale(normal,{},100,1,()=>0),true);
  assert.equal(normal.playerImpales.length,1);
});

test('生命消耗折扣与混沌失去生命只在主技能支付触发',()=>{
  const stats={manaCost:100,skillLifeCost:0,skillShieldCost:0,
    lifeCostReductionPct:.15,chaosSkillUseLoseLifeEsPct:.1,
    fullLife:1000,barrierMax:0,maxMana:0,manaCap:0,
    skillTags:['混沌','法术']};
  const main={playerHp:1000,barrier:0,mana:0,elapsed:0,seed:1,sequence:0};
  assert.equal(paySkillCost(main,stats,'playerHp',{mainSkill:true}),true);
  assert.equal(main.playerHp,815,'85 折后消耗 + 100 混沌失去');
  const secondary={playerHp:1000,barrier:0,mana:0,elapsed:0,seed:1,sequence:0};
  assert.equal(paySkillCost(secondary,stats,'playerHp'),true);
  assert.equal(secondary.playerHp,915,'副支付只有 85 折后消耗');
});

test('宝石等级专精键经动态注册生效',()=>{
  const chaosId=Object.keys(GEM_LEVEL_DATA).find(id=>
    GEM_LEVEL_DATA[id]?.tags?.includes('chaos')
    &&!id.includes('support'));
  assert.ok(chaosId,'应找到混沌主动技能宝石');
  assert.equal(resolveGemLevel(chaosId,20,{allChaosSkillGemLevel:1},true).bonus,1);
  const critSupportId=Object.keys(GEM_LEVEL_DATA).find(id=>
    id.includes('support')&&GEM_LEVEL_DATA[id]?.tags?.includes('critical'));
  assert.ok(critSupportId,'应找到暴击辅助宝石');
  assert.equal(resolveGemLevel(critSupportId,20,
    {allCriticalSupportGemLevel:3},true).bonus,3);
});

test('瘟疫使者专精可选且最大瘟疫值 +20% 真生效',()=>{
  const effect=masteryTypes().poison.effects.find(e=>e.effect===52120);
  assert.ok(effect);
  assert.equal(masterySelectable(effect),true);
  assert.equal(effect.text,'瘟疫使者最大瘟疫值 +20%');
  assert.equal(effect.unimplemented,undefined);
  const cluster=masteryClusters().find(c=>c.type==='poison');
  const s={allocated:cluster.notables.map(n=>n.id),
    masteries:{[cluster.group]:52120},equipment:{weapon:null,offhand:null},
    elapsed:0,stance:'blood',playerHp:500,barrier:100,recent:{},
    charges:{enabled:true,cap:{frenzy:3,power:3,endurance:3},
      stacks:{frenzy:[],power:[],endurance:[]}},
    enemy:{hp:1000,maxHp:1000,ailments:[],curseGems:{}}};
  assert.equal(masteryStats(s,{id:'test',tags:[]},{}).plagueBearerMaxPct,.2);
  const base=pobActiveEncounter('pob-plague-bearer',
    {level:20,inflictedPoison:1e12});
  const boosted=pobActiveEncounter('pob-plague-bearer',
    {level:20,inflictedPoison:1e12,plagueBearerMaxPct:.2});
  assert.ok(base.state.plague>0);
  assert.equal(boosted.state.plague,base.state.plague*1.2);
});
