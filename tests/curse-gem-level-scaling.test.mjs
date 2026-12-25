import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../src/core/engine.mjs';
import {cursePower} from '../src/skills/curses.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// curse-support-* 自创诅咒辅助已删，目录里暂无原版诅咒宝石：宝石等级缩放无来源，
// 只保留基础诅咒强度（首领减半、诅咒效果加成）的结算覆盖。
function character(){
  const state=createGame('witch',811);
  state.level=90;
  equipGemAttributes(state);
  state.skillId='fireball';
  return state;
}

test('剥色辅助的 1–5 级效果从自定义基础值切换到导入的 PoB 抗性值',
  {skip:'curse-support-frailty 已删，无原版诅咒宝石来源'},()=>{});

test('剥色的基础效果保留首领减半与诅咒效果加成',()=>{
  const state=character();
  const enemy={isBoss:false,curseUntil:10};
  state.curses=['frailty'];
  state.elapsed=0;
  assert.equal(cursePower(state,enemy,'frailty',{}),.12);
  const stats={curseEffectPct:.1,frailtyCurseEffectPct:.15};
  assert.equal(cursePower(state,enemy,'frailty',stats),.12*1.25);
  assert.equal(cursePower(state,{...enemy,isBoss:true},'frailty',stats),.12*.5*1.25);
});
