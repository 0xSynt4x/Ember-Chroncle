import test from 'node:test';
import assert from 'node:assert/strict';
import {incoming,incomingParts,outgoing,strike,enemyDefense,enemyHitChannels,expectedIncoming}
  from '../src/combat/defense.mjs';
import {mitigateDamage} from '../src/combat/mitigation.mjs';
import {monsterModEffects} from '../src/combat/monster-mods.mjs';
import {monsterElementalAffinity} from '../src/combat/monster-dynamic-319.mjs';
import {createGame} from '../src/core/engine.mjs';

const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} ≠ ${b}`);
const state=()=>{const s=createGame('warrior',7);s.elapsed=10;return s;};
const foe=(extra={})=>({hp:1e9,maxHp:1e9,ailments:[],startedAt:0,...extra});

test('护甲按实际击中量：parts 未乘倍率不再把物理压到 75% 减伤',()=>{
  const s=state();
  // 护甲 5000、基础物理 100、实际击中 1000（倍率 10）：
  // 减伤=5000/(5000+5*1000)=50%，打 500。旧口径按 100 算减伤 75% 只打 250。
  const e=foe({armour:5000});
  near(outgoing(s,e,1000,{physical:100},undefined,{}),500);
  // 穿刺占位 {physical:1} 同理按存伤实际量算，不再恒 75%。
  near(outgoing(s,e,1000,{physical:1},undefined,{}),500);
  // 实际量就是基础量时护甲减伤 5000/5500≈91%，封顶 75% 打 25。
  near(outgoing(s,e,100,{physical:100},undefined,{}),25);
});

test('overwhelm 扣总物理减伤（护甲+额外封顶 75% 之后）',()=>{
  const s=state();
  // 额外减伤 50% + 护甲减伤 50% 封顶 75%，overwhelm 20% → 55%。
  const e=foe({armour:5000,monsterMods:['steel-infused']});
  // steel 自带额外减伤 30%：30+50 封顶 75，overwhelm 20 → 55%，打 450。
  near(outgoing(s,e,1000,{physical:1},undefined,{overwhelmPct:.2}),450);
  // 无 overwhelm 时封顶 75% 打 250；持续伤害不吃 overwhelm 也不吃护甲，
  // 只吃额外减伤 30%。
  near(outgoing(s,e,1000,{physical:1},undefined,{}),250);
  near(outgoing(s,e,1000,null,'bleed',{overwhelmPct:.2}),700);
});

test('敌抗上限 75% 先封顶再穿透，100% 不再免疫',()=>{
  const s=state();
  const e=foe({monsterMods:['flameweaver']});
  const overcap={mapMonsterResist:.3};
  // 抗火 = 词缀50+地图30=80，封顶75；穿透10后打35。
  near(outgoing(s,e,100,{fire:1},undefined,{...overcap,firePenetration:.1}),35);
  // 无穿透封顶 75 打 25；持续伤害同封顶、穿透不生效。
  near(outgoing(s,e,100,{fire:1},undefined,overcap),25);
  near(outgoing(s,e,100,null,'ignite',{...overcap,firePenetration:.1}),25);
  // mitigation 层同顺序：抗 100 封顶 75 再穿透 10 → 65。
  near(mitigateDamage({damageParts:{fire:100},
    defenses:{resistance:{fire:1},resistCap:.75},penetration:{fire:.1}}).total,35);
});

test('无视抗性时穿透不再生效',()=>{
  const s=state();
  const e=foe({monsterMods:['flameweaver']});
  // 无视抗火按 0 抗结算；再叠 40% 穿透也不多打。
  near(outgoing(s,e,100,{fire:1},undefined,{ignoreFireResistance:1}),100);
  near(outgoing(s,e,100,{fire:1},undefined,
    {ignoreFireResistance:1,firePenetration:.4,elementalPenetration:.2}),100);
  // 不无视时穿透照常：抗火 50-40=10 打 90。
  near(outgoing(s,e,100,{fire:1},undefined,{firePenetration:.4}),90);
});

test('承伤拆攻击/法术：法术格挡、压制、法术躲避对元素部分生效',()=>{
  const s=state();
  s.enemy=foe({monsterMods:['flameweaver']});
  const r={reduction:0,fireResistance:0,coldResistance:0,lightningResistance:0,
    chaosResistance:0,block:0,spellBlock:0,suppression:0,spellDodge:0};
  // flameweaver：25% 转火（×转换倍率，1 级 ×1）+50% 附加火，
  // 火伤再吃 +50% 元素增伤。攻击部分物理 75，法术部分火 112.5。
  const parts=incomingParts(s,r,100,false,false);
  near(parts.attack,75);near(parts.spell,112.5);
  // 法术格挡只挡法术部分；攻击格挡只挡攻击部分。
  near(incomingParts(s,r,100,false,true).spell,0);
  near(incomingParts(s,r,100,true,false).attack,0);
  near(incomingParts(s,r,100,true,false).spell,112.5);
  // 压制真扣法术部分一半。
  near(incomingParts(s,r,100,false,false,true).spell,56.25);
  near(incomingParts(s,r,100,false,false,true).attack,75);
  // 期望承伤含法术格挡/压制/躲避。
  const plain=expectedIncoming(s,r,100);
  near(plain,187.5);
  assert.ok(expectedIncoming(s,{...r,spellBlock:.5},100)<plain);
  assert.ok(expectedIncoming(s,{...r,suppression:1},100)<plain);
  assert.ok(expectedIncoming(s,{...r,spellDodge:.5},100)<plain);
  // 纯物理怪没有法术通道，格挡判定不触发。
  s.enemy=foe({});
  assert.deepEqual(enemyHitChannels(s,r),{attack:true,spell:false});
  near(incomingParts(s,r,100,false,true).attack,100);
});

test('元素均衡回 3.19：未击中曝露 -25%，击中元素不加抗，纯物理不触发',()=>{
  const s=state();
  const e=foe({});
  const stats={elementalEquilibrium:1};
  strike(s,e,100,{fire:1},undefined,stats);
  const d=enemyDefense(s,e,stats);
  near(d.resistance.fire,0);
  near(d.resistance.cold,-.25);
  near(d.resistance.lightning,-.25);
  // 下一击打冰：冰无曝露、火/电曝露 -25%（覆盖上一状态）。
  strike(s,e,100,{cold:1},undefined,stats);
  const d2=enemyDefense(s,e,stats);
  near(d2.resistance.cold,0);near(d2.resistance.fire,-.25);
  // 全元素击中：无未击中元素，三抗都不动。
  strike(s,e,100,{fire:1,cold:1,lightning:1},undefined,stats);
  const d3=enemyDefense(s,e,stats);
  near(d3.resistance.fire,0);near(d3.resistance.cold,0);
  near(d3.resistance.lightning,0);
  // 纯物理击中不触发、不清除。
  const e2=foe({});
  strike(s,e2,100,{physical:1},undefined,stats);
  assert.equal(e2.equilibrium,undefined);
  // 4 秒后过期。
  strike(s,e,100,{fire:1},undefined,stats);
  s.elapsed+=5;
  near(enemyDefense(s,e,stats).resistance.cold,0);
});

test('钢铁灌注 overwhelm 消费到玩家承伤，减伤回 3.19 的 30%',()=>{
  const s=state();
  const fx=monsterModEffects({monsterMods:['steel-infused']});
  near(fx.overwhelm,.1);near(fx.physicalReduction,.3);
  const r={reduction:.5,fireResistance:0,coldResistance:0,
    lightningResistance:0,chaosResistance:0};
  s.enemy=foe({});
  near(incoming(s,r,100,false,false),50);
  // 钢铁还提高40%物理伤害；压倒后承伤 100×1.4×(1-.4)=84。
  s.enemy=foe({monsterMods:['steel-infused']});
  near(incoming(s,r,100,false,false),84);
});

test('元素强化按四秒五属性循环，抗性不凭空增加',()=>{
  const s=state();
  const d=enemyDefense(s,foe({monsterMods:['empowered-elements']}),{});
  near(d.resistance.fire,0);near(d.resistance.cold,0);
  near(d.resistance.lightning,0);near(d.resistance.chaos,0);
  const fx=monsterModEffects({monsterMods:['empowered-elements']});
  near(fx.extraRandomElement,0);
  assert.deepEqual(fx.extraAs,{});
  s.enemy=foe({name:'元素怪',startedAt:10,monsterMods:['empowered-elements']});
  const r={reduction:0,fireResistance:0,coldResistance:0,
    lightningResistance:0,chaosResistance:0};
  const parts=incomingParts(s,r,100,false,false);
  near(parts.attack,100);near(parts.spell,100);
  assert.equal(monsterElementalAffinity(s.enemy,s.elapsed),'fire');
  s.elapsed+=12;
  assert.equal(monsterElementalAffinity(s.enemy,s.elapsed),'physical');
  const physical=incomingParts(s,r,100,false,false);
  near(physical.attack,160);near(physical.spell,0);
});
