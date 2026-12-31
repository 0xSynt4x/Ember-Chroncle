import assert from 'node:assert/strict';
import test from 'node:test';
import {createGame, getStats} from '../src/core/engine.mjs';
import {CLASS_RULES} from '../src/core/class-rules.mjs';
import {gemInstance} from '../src/skills/gem-instances.mjs';
import {skillForId, canUseSkill} from '../src/skills/skill-data.mjs';

// PoE 3.19 starting gems (Twilight Strand guaranteed drop).
const EXPECTED = {
  warrior: 'heavy',              // 重击
  ranger: 'pob-burning-arrow',   // 燃烧箭矢
  witch: 'fireball',             // 火球术
  duelist: 'double',             // 双重打击
  templar: 'pob-glacial-hammer', // 冰霜之锤 (Holy Strike is post-3.19)
  shadow: 'viper',               // 毒蛇打击
  scion: 'pob-spectral-throw',   // 灵体投掷
};

test('each class starts with its 3.19 starting skill socketed and usable', () => {
  for (const [classId, skillId] of Object.entries(EXPECTED)) {
    assert.equal(CLASS_RULES[classId].skill, skillId, classId + ' rule');
    const state = createGame(classId, 319);
    assert.equal(state.skillId, skillId, classId + ' skillId');
    const socketedId = state.equipment.weapon.sockets.gemIds[0];
    assert.equal(gemInstance(state, socketedId).definitionId, skillId,
      classId + ' socketed in starter weapon');
    assert.equal(gemInstance(state, socketedId).level, 1, classId + ' level 1');
    const skill = skillForId(skillId);
    assert.equal(skill.unlockLevel, 1, classId + ' unlock level 1');
    assert.ok(canUseSkill(skill, CLASS_RULES[classId].weapon),
      classId + ' starter weapon can use ' + skillId);
    assert.ok(getStats(state).dps > 0, classId + ' starter dps positive');
  }
});
