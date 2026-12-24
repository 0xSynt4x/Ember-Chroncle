import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame} from '../src/core/engine.mjs';
import {linkedGemLevel} from '../src/core/systems.mjs';
import {GEM_LEVEL_DATA} from '../src/data/gem-level-data.mjs';
import {curseGemInfo,cursePower} from '../src/skills/curses.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {linkSupports,setGemInstanceProgress} from './support-fixtures.mjs';

function character(withSupport){
  const state=createGame('witch',811);
  state.level=90;
  equipGemAttributes(state);
  state.skillId='fireball';
  if(withSupport)linkSupports(state,['mechanic-curse-frailty']);
  return state;
}

test('剥色辅助的 1–5 级效果从自定义基础值切换到导入的 PoB 抗性值',()=>{
  const state=character(true);
  const sourceValues=GEM_LEVEL_DATA['mechanic-curse-frailty'].values[0];
  const expected=[.12,.12,...sourceValues.slice(2,5).map(value=>-value/100)];
  const actual=[];

  for(let level=1;level<=5;level++){
    setGemInstanceProgress(state,'mechanic-curse-frailty',{level,xp:0});
    const linked=linkedGemLevel(state,'mechanic-curse-frailty');
    assert.equal(linked.level,level);
    actual.push(curseGemInfo(state,'frailty').power);
  }

  assert.deepEqual(actual,expected);
  assert.deepEqual(actual,[.12,.12,.17,.18,.18]);
});

test('剥色的等级效果保留基础诅咒、首领减半与诅咒效果加成',()=>{
  const state=character(false);
  const enemy={isBoss:false,curseUntil:10};
  state.curses=['frailty'];
  state.elapsed=0;
  assert.equal(cursePower(state,enemy,'frailty',{}),.12);

  const linked=character(true);
  setGemInstanceProgress(linked,'mechanic-curse-frailty',{level:3,xp:0});
  linked.curses=['frailty'];
  linked.elapsed=0;
  const stats={curseEffectPct:.1,frailtyCurseEffectPct:.15};
  assert.equal(cursePower(linked,enemy,'frailty',stats),.17*1.25);
  assert.equal(cursePower(linked,{...enemy,isBoss:true},'frailty',stats),.17*.5*1.25);
});
