import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,getStats} from '../src/core/engine.mjs';
import * as allies from '../src/combat/allies.mjs';
import {allyText} from '../src/ui/ally-view.mjs';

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
  const {s,stats,step}=fight('pack',{minionPhysicalReduction:.2,minionResistance:.1,minionChaosResistance:.5,minionRegenPct:.04});
  s.zoneId=6;
  const [front,back]=s.allies.units;
  allies.woundAlly(s,stats,100);
  near(front.hp,300-40*(.65*.8+.25*.5+.1*.3));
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
    const evasion=125/(125+900+s.level*12);
    const attack=26*(1-evasion);
    const armor=30/(30+180+s.level*12+attack*10);
    near(front.hp,front.maxHp-attack*(1-armor)-14*.22);
    const hp=front.hp;
    step();
    near(front.hp,hp+2);
    stats.allyAura={};
    allies.woundAlly(s,stats,100);
    step();
    const elementalTaken=mode==='pack'?.6:1;
    near(front.hp,hp+2-26-14*elementalTaken);
  });
}

test('灵能神盾给侍从转移生命、护盾、格挡与施法速度，图腾不继承',()=>{
  const minionShield={maxHp:20,energyShield:10,block:.25,spellBlock:.5,castSpeed:.2};
  const {s,stats,step}=fight('pack',{minionShield});
  const [front,back]=s.allies.units;
  assert.equal(front.maxHp,330);
  allies.woundAlly(s,stats,100);
  near(front.hp,330-26*.75-14*.5*.6);
  step();
  near(front.timer,.25);
  near(back.timer,.3);
  const totem=fight('totem',{minionShield});
  allies.woundAlly(totem.s,totem.stats,100);
  near(totem.s.allies.units[0].hp,510);
});
