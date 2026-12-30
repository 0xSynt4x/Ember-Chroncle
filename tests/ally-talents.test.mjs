import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats} from '../src/core/engine.mjs';
import * as allies from '../src/combat/allies.mjs';
import {allyText} from '../src/ui/ally-view.mjs';
import {monsterBaseAccuracy,hitChanceVsEvasion} from '../src/data/monster-data.mjs';
import {currentArea} from '../src/core/systems.mjs';

const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-7,`${actual} != ${expected}`);
function fight(mode,bonuses){
  const s=createGame('witch',33);
  s.enemy={hp:1e6,startedAt:0};
  s.allies.mode=mode;
  const stats={...getStats(s),fullLife:1000,...bonuses};
  const step=()=>{
    s.elapsed+=.25;
    allies.tickAllies(s,stats,()=>{});
  };
  step();
  if(mode==='pack'){
    // These attribute cases start with both minions in contact with the target.
    step();step();
    for(const unit of s.allies.units)unit.timer=0;
  }
  return {s,stats,step};
}

test('后排施法独立计时，前排阵亡与补位保留法师进度',()=>{
  const {s,stats,step}=fight('pack',{minionCastSpeed:.5});
  const [front,caster]=s.allies.units;
  step();
  near(front.timer,.25);
  near(caster.timer,.375);
  allies.woundAlly(s,stats,1000);
  step();step();
  assert.equal(s.allies.hits,1);
  near(caster.timer,.125);
  for(let i=0;i<14;i++)step();
  assert.equal(s.allies.units.length,2);
  assert.equal(s.allies.units[1],caster);
  near(caster.timer,.375);
  assert.match(allyText(s,stats),/施法/);
});

test('侍从各伤害类型的防御独立结算，生命回复受上限约束',()=>{
  // Attack/spell split (player口径): physical 40 is the attack
  // portion, enemy extra fire/chaos are spell portions mitigated by
  // their own resistances.
  const {s,stats,step}=fight('pack',{minionPhysicalReduction:.2,minionResistance:.1,minionChaosResistance:.5,minionRegenPct:.04,
    enemyExtraAs:{fire:.5,chaos:.25}});
  s.zoneId=6;
  const [front,back]=s.allies.units;
  allies.woundAlly(s,stats,100);
  near(front.hp,300-(40*.8+20*.5+10*.3));
  const wounded=front.hp;
  step();
  near(front.hp,wounded+3);
  near(back.hp,back.maxHp);
});

test('先祖魂约自动部署图腾，额外数量与返还同步，存档按当前天赋验证',()=>{
  const {s,stats,step}=fight('off',{ancestralBond:1,totemLimit:1});
  allies.syncAllies(s,stats);
  assert.equal(s.allies.mode,'totem');
  for(let i=0;i<22;i++)step();
  assert.equal(s.allies.units.length,3);
  assert.equal(s.allies.hits,3);
  assert.throws(()=>allies.validateAllyLimits(s,{...stats,totemLimit:0}),/随从|图腾/);
  stats.totemLimit=0;
  allies.syncAllies(s,stats);
  assert.equal(s.allies.units.length,2);
  assert.doesNotThrow(()=>allies.validateAllyLimits(s,stats));
});

for(const mode of ['pack','totem']){
  test(`${mode} 共享光环的护甲、闪避、元素抗性和回复均作用于前排`,()=>{
    const allyAura={armor:20,armorPct:.5,evasionRating:100,evasionRatingPct:.25,regen:8,resistance:.9,resistCap:.03};
    const {s,stats,step}=fight(mode,{allyAura});
    const front=s.allies.units[0];
    allies.woundAlly(s,stats,100);
    // No enemy elemental portion: the whole 40 is physical attack
    // damage; evasion and armour settle against it.
    const evasion=1-hitChanceVsEvasion(monsterBaseAccuracy(currentArea(s).level),125);
    const attack=40*(1-evasion);
    const armor=30/(30+5*attack);
    near(front.hp,front.maxHp-attack*(1-armor));
    const hp=front.hp;
    step();
    near(front.hp,hp+2);
    stats.allyAura={};
    allies.woundAlly(s,stats,100);
    step();
    const evasion2=1-hitChanceVsEvasion(monsterBaseAccuracy(currentArea(s).level),0);
    near(front.hp,hp+2-40*(1-evasion2));
  });
}

test('灵能神盾给侍从转移生命、护盾、格挡与施法速度，图腾不继承',()=>{
  const minionShield={maxHp:20,energyShield:10,block:.25,spellBlock:.5,castSpeed:.2};
  const {s,stats,step}=fight('pack',{minionShield});
  const [front,back]=s.allies.units;
  assert.equal(front.maxHp,330);
  allies.woundAlly(s,stats,100);
  // Physical-only hit: attack block .25 settles, spell block unused.
  near(front.hp,330-40*.75);
  step();
  near(front.timer,.25);
  near(back.timer,.3);
  const totem=fight('totem',{minionShield});
  allies.woundAlly(totem.s,totem.stats,100);
  near(totem.s.allies.units[0].hp,510);
});
