import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyGemScope, RETALIATION_DISCARDED_IDS} from '../src/skills/gem-scope.mjs';
import {isGemAvailable} from '../src/skills/gem-instances.mjs';
import {GEM_IDS} from '../src/core/systems.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';

// User decision 2026-12-26: retaliation skill gems removed outright,
// Cast when Stunned support kept.
const DISCARDED = [
  ['CrushingFist', 'pob-crushing-fist'],
  ['Eviscerate', 'pob-eviscerate'],
  ['GlacialShieldSwipe', 'pob-glacial-shield-swipe'],
  ['Swordstorm', 'pob-swordstorm'],
  ['VengefulCry', 'pob-vengeful-cry'],
  ['DivineRetribution', 'pob-divine-retribution'],
  ['DefiledForces', 'pob-defiled-forces'],
  ['SupportExpertRetaliation', 'pob-support-expert-retaliation'],
];

test('retaliation gems are discarded and unavailable', () => {
  for (const [effectId, id] of DISCARDED) {
    const scope = classifyGemScope({effectId});
    assert.equal(scope.completionStatus, 'discarded', effectId);
    assert.equal(scope.completionReason, 'retaliation-discarded', effectId);
    assert.equal(isGemAvailable(id), false, id);
    assert.equal(GEM_IDS.includes(id), false, id);
    assert.ok(RETALIATION_DISCARDED_IDS.has(id), id);
  }
});

test('cast when stunned stays in scope and available', () => {
  const scope = classifyGemScope({effectId: 'SupportCastWhenStunned'});
  assert.equal(scope.completionStatus, 'in-scope');
  assert.equal(isGemAvailable('pob-support-cast-when-stunned'), true);
  assert.ok(GEM_IDS.includes('pob-support-cast-when-stunned'));
});

test('arsenal of vengeance keystone is annotated as no-effect', () => {
  const node = TREE_NODES.find(n => n.pobId === 21210);
  assert.ok(node);
  assert.match(node.description, /反击技能已移除，本基石当前无效果/);
});
