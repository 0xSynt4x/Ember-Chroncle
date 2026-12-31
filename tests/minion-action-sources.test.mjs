import test from 'node:test';
import assert from 'node:assert/strict';
import {MINION_GEM_DATA} from '../src/data/minion-gem-data.mjs';
import {MINION_ACTION_DATA} from '../src/data/minion-action-data.mjs';
import {minionFamilyRulesFor} from '../src/skills/minion-family-rules.mjs';

function allActions() {
  return MINION_GEM_DATA.flatMap(gem => {
    const rules = minionFamilyRulesFor(gem.id, {level: 20});
    return Object.values(rules.actorRules).flatMap(actor => actor.actions);
  });
}

test('default Melee action uses its imported PoB other.lua definition', () => {
  const zombie = minionFamilyRulesFor('summon-zombie');
  const melee = zombie.actorRules.RaisedZombie.actions.find(action => action.id === 'Melee');

  assert.ok(MINION_ACTION_DATA.Melee);
  assert.ok(MINION_ACTION_DATA.Melee.skillTypes.includes('Multistrikeable'));
  assert.equal(melee.actionMode, 'melee');
  assert.equal(melee.pobActionId, 'Melee');
});

test('every actor action without a PoB skill record is utility or explicitly unsupported', () => {
  const missing = [...new Map(allActions()
    .filter(action => !MINION_ACTION_DATA[action.id])
    .map(action => [action.id, action])).values()];
  const unsupported = missing.filter(action => action.unsupported);
  const utilities = missing.filter(action => !action.unsupported);

  assert.deepEqual(utilities.map(action => action.id).sort(), [
    'ChampionTeleport',
    'GASummonReaperDash',
    'GSVaalAbsolutionEmerge',
    'MonsterQuickDodgeRunUnarmed',
    'RelicTeleport',
    'ReaperConsumeMinionForHeal',
    'SkitterbotDetonateMines',
    'SummonedReaperDash',
    'TeleportVaalDomination',
  ].sort());
  for (const action of utilities) {
    assert.equal(action.actionMode, 'none', action.id);
    assert.ok(['utility', 'mine-detonation'].includes(action.trigger), action.id);
  }

  assert.deepEqual(unsupported.map(action => action.id).sort(), [
    'EAASummonedReaperComboAttack',
    'GASummonReaperComboRightSlash',
    'GASummonReaperDashImpactSlash',
    'GASummonReaperUltimateRightSlash',
    'GAVaalDominationTeleportSlam',
    'GTVaalAbsolutionLarge',
    'VaalDominationSunderMelee',
  ].sort());
  for (const action of unsupported) {
    assert.ok(action.unsupportedReason, action.id);
    assert.equal(action.actionMode, 'none', action.id);
    assert.equal(action.trigger, 'utility', action.id);
    assert.equal(action.pobActionId, undefined, action.id);
    assert.equal(action.proxyOf, undefined, action.id);
    assert.equal(action.damageParts, undefined, action.id);
  }
});
