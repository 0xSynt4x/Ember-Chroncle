import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceGame,createGame,generateItem,getStats,perform,pointBlankMore,serializeGame,deserializeGame} from '../src/core/engine.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {dotMultiplier,perfectAgonyDotBonus} from '../src/combat/conversion.mjs';
import {incomingParts} from '../src/combat/defense.mjs';
import {drainHit,paymentPool,tickRecovery} from '../src/combat/survival.mjs';
import {explodeLowLifeMinions} from '../src/combat/allies.mjs';
import {inflictPlayerAilment} from '../src/combat/player-ailments.mjs';

// The formerly adapted nodes, restored to the original PoB 3.19 keystone
// at the same tree position (Glacial Cage / Bitter Frost are post-3.19).
const RESTORED=[
  ['warrior-0-10','resoluteTechnique','坚毅之心'],['warrior-1-10','ironReflexes','霸体'],
  ['warrior-2-10','bloodMagic','血魔法'],['core-warrior','imbalancedGuard','失衡卫士'],
  ['ranger-0-10','pointBlank','零点射击'],['ranger-1-10','windDancer','风舞者'],
  ['ranger-2-10','arrowDancing','箭矢闪跃'],['core-ranger','acrobatics','移形换影'],
  ['witch-0-10','elementalOverload','元素超载'],['witch-1-10','minionInstability','召唤生物不稳定'],
  ['witch-2-10','avatarOfFire','火之化身'],
  ['duelist-0-10','crimsonDance','绯红舞蹈'],['duelist-1-10','vaalPact','瓦尔冥约'],
  ['duelist-2-10','glancingBlows','侧身之击'],['core-duelist','versatileCombatant','全能斗士'],
  ['templar-0-10','divineShield','神圣护盾'],['templar-1-10','zealotsOath','狂热誓言'],
  ['templar-2-10','runebinder','符文绑定'],
  ['shadow-0-10','perfectAgony','完美苦痛'],['shadow-1-10','ghostDance','鬼魅舞步'],
  ['shadow-2-10','letheShade','遗忘之影'],['core-shadow','ghostReaver','灵能护体'],
  ['scion-0-10','eternalYouth','青春永驻'],['scion-1-10','conduit','能量连接'],
  ['scion-2-10','theAgnostic','惘信者'],['core-scion','solipsism','唯我论'],
];
const CUSTOM=['bloodSacrifice','ironSkin','steadyBlows','focus','elementalCycle','soulPact',
  'burningHeart','shieldOath','holyEcho','toxicGrowth','ambush','lastStand','fatefulStrike',
  'flaskBlood','bloodContract','borrowLight','siphon'];

function build(classId='scion',effects=[],level=80){
  const s=createGame(classId,4242);s.level=level;s.running=true;s.autoFlask=false;
  for(const effect of effects){
    const node=TREE_NODES.find(n=>n.effect===effect||n.passiveEffects?.includes(effect));
    assert.ok(node,effect);s.allocated.push(node.id);
  }
  const stats=getStats(s);
  s.playerHp=stats.maxHp*.5;s.mana=stats.manaCap;s.barrier=0;
  s.enemy={name:'基石试验目标',hp:1e7,maxHp:1e7,damage:0,interval:10,isBoss:false,actions:0,
    ailments:[],chill:0,chillTime:0,shock:0,shockTime:0,stun:0,distance:30,startedAt:0};
  return s;
}
const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);

test('自创基石已删除并恢复为 3.19 原版基石',()=>{
  assert.equal(TREE_NODES.filter(n=>n.adapted).length,0);
  assert.equal(TREE_NODES.filter(n=>n.kind==='keystone').length,43);
  for(const [id,effect,name] of RESTORED){
    const node=TREE_NODES.find(n=>n.id===id);
    assert.ok(node,id);assert.equal(node.effect,effect,id);assert.equal(node.name,name,id);
    assert.equal(node.kind,'keystone',id);
    assert.equal(node.unsupported,undefined,id);
  }
  for(const effect of CUSTOM)
    assert.ok(!TREE_NODES.some(n=>n.effect===effect||n.passiveEffects?.includes(effect)),effect);
});

test('坚毅之心/霸体/血魔法/失衡卫士',()=>{
  const rt=getStats(build('warrior',['resoluteTechnique']));
  assert.equal(rt.hitChance,1);assert.equal(rt.critChance,0);
  const plain=getStats(build('warrior'));
  const irBuild=build('warrior',['ironReflexes']);
  irBuild.allocated.push(...TREE_NODES.filter(n=>n.stats?.evasionRating).slice(0,6).map(n=>n.id));
  const ir=getStats(irBuild);
  assert.equal(ir.evasion,0);assert.ok(ir.armor>plain.armor);
  const bmS=build('warrior',['bloodMagic']),bm=getStats(bmS);
  assert.equal(bm.maxMana,0);assert.equal(bm.manaCap,0);
  assert.ok(bm.fullLife>plain.fullLife*1.05);
  assert.equal(paymentPool(bmS,{...bm,manaCost:10},true),'playerHp');
  const ig=getStats(build('warrior',['imbalancedGuard']));
  assert.ok(ig.fireResistance<=.5&&ig.coldResistance<=.5&&ig.lightningResistance<=.5);
  assert.ok(ig.reduction<=.5);
});

test('零点射击距离曲线/风舞者/箭矢闪跃/移形换影',()=>{
  near(pointBlankMore(10),.3);near(pointBlankMore(35),0);near(pointBlankMore(120),-.3);
  assert.ok(pointBlankMore(20)>0&&pointBlankMore(60)<0);
  const wd=build('ranger',['windDancer']);
  assert.equal(getStats(wd).windDancerRecent,false);
  wd.lastAttackHitAt=wd.elapsed;
  assert.equal(getStats(wd).windDancerRecent,true);
  const ad=build('ranger',['arrowDancing']);
  ad.allocated.push(...TREE_NODES.filter(n=>n.stats?.evasionRating).slice(0,6).map(n=>n.id));
  ad.enemy.distance=30;
  const distant=getStats(ad);ad.enemy.distance=5;const melee=getStats(ad);
  assert.equal(distant.arrowDancingProjectile,true);
  assert.equal(melee.arrowDancingProjectile,false);
  assert.ok(distant.evasion>melee.evasion);
  const acro=build('ranger',['acrobatics']);
  acro.allocated.push(...TREE_NODES.filter(n=>n.stats?.suppression).slice(0,4).map(n=>n.id));
  const acroStats=getStats(acro);
  assert.equal(acroStats.suppression,0);
  assert.ok(acroStats.spellDodge>0&&acroStats.spellDodge<=.75);
});

test('元素超载/召唤生物不稳定/火之化身',()=>{
  const eo=build('witch',['elementalOverload']);
  const before=getStats(eo);
  eo.elementalOverloadUntil={[eo.skillId]:eo.elapsed+8};
  const active=getStats(eo);
  assert.equal(active.elementalOverloadActive,true);
  assert.ok(active.damageParts.fire>before.damageParts.fire*1.3);
  const mi=build('witch',['minionInstability']);
  mi.allies.mode='minion';
  mi.allies.units=[{id:1,hp:40,maxHp:100,family:'summon-zombie'}];
  const enemyHp=mi.enemy.hp;
  explodeLowLifeMinions(mi,getStats(mi),()=>{});
  assert.equal(mi.allies.units.length,0);
  assert.ok(mi.enemy.hp<enemyHp);
  const aof=getStats(build('warrior',['avatarOfFire']));
  assert.ok(aof.damageParts.fire>0);
  assert.equal(aof.damageParts.cold+aof.damageParts.lightning+aof.damageParts.chaos,0);
});

test('绯红舞蹈/瓦尔冥约/侧身之击/全能斗士',()=>{
  const cd=build('duelist',['crimsonDance']);
  cd.enemy.ailments=Array.from({length:10},(_,i)=>({kind:'bleed',rate:i+1,remaining:1}));
  advanceGame(cd,.25);
  assert.ok(cd.enemy.dotDamage>0);
  // Vaal Pact (3.19): leech recovery per second and its cap are doubled,
  // leech is not instant, Life Regeneration has no effect, and other
  // recovery (flasks, life on hit/kill, recoup) works again.
  const vp=build('duelist',['vaalPact']),vpStats=getStats(vp);
  const plainStats=getStats(build('duelist'));
  near(vpStats.lifeLeechCap,plainStats.lifeLeechCap*2,1e-9);
  const hp=vp.playerHp;
  drainHit(vp,{...vpStats,lifeLeech:.02},10000,1,undefined,false,true);
  assert.equal(vp.playerHp,hp,'melee leech is not instant');
  assert.equal(vp.leech.life.length,1);
  near(vp.leech.life[0].time,1.5,1e-9); // 3s instance at doubled rate
  const regenHp=vp.playerHp;
  tickRecovery(vp,{...vpStats,regen:1000,chargeRate:0},1);
  assert.ok(vp.playerHp>regenHp,'leech instance recovers');
  const vp2=build('duelist',['vaalPact']),vp2Stats=getStats(vp2);
  const hp2=vp2.playerHp;
  tickRecovery(vp2,{...vp2Stats,regen:1000,chargeRate:0},1);
  assert.equal(vp2.playerHp,hp2,'life regeneration has no effect');
  vp2.flaskCharges=30;vp2.flaskCooldown=0;
  assert.equal(perform(vp2,'flask').ok,true,'life flask recovery works');
  const gb=getStats(build('duelist',['glancingBlows']));
  assert.equal(gb.blockEffect,.65);
  const parts=incomingParts(build('duelist'),gb,1000,true,true,false);
  assert.ok(parts.attack>0&&parts.spell>0,'blocked hits still deal 65%');
  // Versatile Combatant (3.19): both block caps -25% (75% -> 50%),
  // overcapped attack block converts to spell block at 2:1.
  const vcBuild=build('duelist',['versatileCombatant']);
  const shieldBase=ITEM_BASES.find(b=>b.english==='Splintered Tower Shield');
  vcBuild.equipment.offhand=applyBase(
    generateItem(vcBuild,30,'normal','offhand'),shieldBase,()=>.5);
  vcBuild.allocated.push(...TREE_NODES
    .filter(n=>n.conditions?.some(c=>c.stats?.block)).map(n=>n.id));
  const vc=getStats(vcBuild);
  near(vc.block,.5,1e-9);
  near(vc.spellBlock,.5,1e-9); // overcapped attack block converts 2:1, capped -25%
});

test('神圣护盾/狂热誓言/符文绑定',()=>{
  const ds=build('templar',['divineShield']),dsStats=getStats(ds);
  assert.ok(dsStats.barrierMax<=dsStats.armor);
  ds.divineShieldPrevented=[{at:ds.elapsed,amount:1000}];
  ds.barrier=0;
  tickRecovery(ds,{...dsStats,regen:0,chargeRate:0,barrierMax:1000},1);
  near(ds.barrier,30,1e-6);
  const zo=build('templar',['zealotsOath']),zoStats=getStats(zo);
  zo.barrier=0;const hp=zo.playerHp;
  tickRecovery(zo,{...zoStats,chargeRate:0,barrierMax:1000},1);
  assert.equal(zo.playerHp,hp);
  assert.ok(zo.barrier>0,'regen applies to energy shield');
  const rb=getStats(build('templar',['runebinder']));
  const plain=getStats(build('templar'));
  assert.equal(rb.totemLimit,(plain.totemLimit||0)-1);
});

test('完美苦痛/鬼魅舞步/遗忘之影/灵能护体',()=>{
  // Perfect Agony (3.19): crit-multiplier modifiers apply at 50% to the
  // DoT multiplier of ailments from crits only; hit damage is 30% less.
  near(perfectAgonyDotBonus({perfectAgony:1,critMulti:2}),.25);
  near(perfectAgonyDotBonus({perfectAgony:1,critMulti:1.5}),0);
  near(perfectAgonyDotBonus({critMulti:3}),0);
  near(dotMultiplier({perfectAgony:1,critMulti:2,dotMultiplier:.5},'fire','ignite',true),1.75);
  near(dotMultiplier({perfectAgony:1,critMulti:2,dotMultiplier:.5},'fire','ignite'),1.5);
  near(dotMultiplier({perfectAgony:1,critMulti:2,dotMultiplier:.5},'fire',undefined,true),1.5);
  const paStats=getStats(build('shadow',['perfectAgony']));
  const plainShadow=getStats(build('shadow'));
  near(paStats.typedDamage/plainShadow.typedDamage,.7,.02);
  assert.deepEqual(paStats.damageParts,plainShadow.damageParts);
  const gd=build('shadow',['ghostDance']);
  advanceGame(gd,2.25);
  assert.ok(gd.ghostShrouds>=1);
  assert.ok(getStats(gd).barrierMax<=Math.floor(getStats(gd).evasionRating));
  const ls=build('shadow',['letheShade']),lsStats={...getStats(ls),enemyAilmentChance:1};
  ls.zoneId=2;ls.activeMap={item:{mods:[{id:'MapMonstersChanceToInflictStatusAilmentsMapWorlds',values:[13,8,5,15]}]}};
  inflictPlayerAilment(ls,lsStats,1e6,false,()=>0);
  assert.ok(ls.playerAilments.shock>=4,'ailment duration doubled');
  const gr=build('shadow',['ghostReaver']),grStats=getStats(gr);
  assert.equal(grStats.chargeRate,0);
  gr.barrier=0;const hp=gr.playerHp;
  drainHit(gr,{...grStats,lifeLeech:.02,barrierMax:1000,energyShield:1000},10000,1);
  assert.equal(gr.playerHp,hp);
  assert.ok(gr.leech.energyShield.length>0,'life leech becomes energy shield leech');
});

test('青春永驻/能量连接/惘信者/唯我论',()=>{
  const ey=build('scion',['eternalYouth']),eyStats=getStats(ey);
  ey.barrier=0;ey.lastDamageAt=-10;const hp=ey.playerHp;
  tickRecovery(ey,{...eyStats,regen:0,chargeRate:100,chargeDelay:0},1);
  assert.equal(ey.barrier,0);
  assert.ok(ey.playerHp>hp,'recharge applies to life');
  const conduit=build('scion',['conduit']);
  conduit.charges.enabled=true;
  conduit.charges.stacks.frenzy=[{expiresAt:99},{expiresAt:99}];
  conduit.charges.stacks.power=[{expiresAt:99}];
  conduit.charges.stacks.endurance=[{expiresAt:99},{expiresAt:99},{expiresAt:99}];
  const conduitStats=getStats(conduit),plainStats=getStats(build('scion'));
  assert.ok(conduitStats.minionAttackSpeed>(plainStats.minionAttackSpeed||0));
  assert.ok(conduitStats.minionCritChancePct>(plainStats.minionCritChancePct||0));
  assert.deepEqual(conduitStats.conduitCharges,{frenzy:2,power:1,endurance:3});
  const ag=build('scion',['theAgnostic']),agStats=getStats(ag);
  assert.equal(agStats.barrierMax,0);
  ag.mana=agStats.manaCap;const agHp=ag.playerHp,mana=ag.mana;
  advanceGame(ag,.25);
  assert.ok(ag.mana<mana,'sacrifices mana while not on full life');
  assert.ok(ag.playerHp>agHp);
  const sol=getStats(build('scion',['solipsism']));
  const plain=getStats(build('scion'));
  assert.ok(sol.intelligence>0);
  assert.ok(sol.barrierMax<=plain.barrierMax);
});

test('原版基石状态可存档往返',()=>{
  const s=build('shadow');
  assert.ok(perform(s,'allocate-path',{nodeId:TREE_NODES.find(n=>n.effect==='ghostDance').id}).ok);
  s.enemy=null;advanceGame(s,.25);s.enemy.chillSeconds=3;
  s.ghostShrouds=2;s.lastAttackHitAt=0;s.letheDotSince=0;
  s.elementalOverloadUntil={[s.skillId]:s.elapsed+8};
  s.divineShieldPrevented=[{at:s.elapsed,amount:100}];
  const loaded=deserializeGame(serializeGame(s));
  assert.equal(loaded.ghostShrouds,2);
  assert.deepEqual(loaded.elementalOverloadUntil,s.elementalOverloadUntil);
  assert.equal(loaded.enemy.chillSeconds,3);
});
