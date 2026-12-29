import test from 'node:test';
import assert from 'node:assert/strict';
import {RATIO_STATS, STAT_NAMES, TREE_NODES} from '../src/core/data.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {createGame} from '../src/core/engine.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';

test('主树固定和条件属性都使用中文名与正确的百分比单位', () => {
  const flat = new Set([
    'strength', 'intelligence', 'dexterity', 'accuracy', 'armor', 'energyShield', 'evasionRating',
    'maxHp', 'bonusMana', 'bonusManaHit', 'lifeOnHit', 'lifeOnKill', 'manaOnKill',
    'esOnKill', 'lifeOnBlock', 'regen', 'bonusManaRegen', 'meleePhysicalReflect',
    'manaFlaskChargesPer3s', 'lifeFlaskChargesPer3s', 'lifeFlaskChargeOnHit', 'attackManaOnHit', 'esOnSuppress', 'lifeFlaskChargesOnSuppress', 'lifeOnHitAmount',
    'maxRage', 'rageOnMeleeHit', 'rageOnAxeHit', 'rageOnRetaliationHit', 'rageWhenHit', 'rageLossDelay',
    'maxFrenzyCharges', 'maxPowerCharges', 'maxEnduranceCharges',
    'minFrenzyCharges', 'minPowerCharges', 'minEnduranceCharges', 'extraExerts',
    'impaleExtraHits', 'trapLimit', 'mineLimit', 'totemLimit', 'additionalArrows', 'additionalProjectiles', 'allCurseSkillGemLevel',
    'manaOnHitIfManaFlaskRecent',
    // Flat counts, seconds, booleans and per-unit armour (not percentages).
    'hexDoomBonus', 'phasingOnKillDuration', 'ignoreArmourMovementPenalty',
    'additionalCorpses', 'daggerCritPoison', 'bleedingMoveMinionSafe',
    'additionalPierce', 'minionAttackSpeedAffectsYou', 'crushOnFullLifeSeconds',
    'enemiesCannotLeechYou', 'fortifyMaxBonus', 'additionalCurse',
    'knockbackOnStaffCrit', 'strikeAdditionalTargets', 'additionalBrands',
    'flaskRemovesMaimHinder', 'maxDoomBonus', 'armorPerTotem',
    'guardRemovesBleeding', 'guardRemovesCorruptedBlood', 'minionDamageAffectsYou',
  ]);
  assert.equal(new Set(RATIO_STATS).size, RATIO_STATS.length);
  for (const node of TREE_NODES) {
    for (const {stats} of [node, ...(node.conditions ?? [])]) {
      for (const key of Object.keys(stats ?? {})) {
        assert.match(STAT_NAMES[key] ?? '', /\p{Script=Han}/u, `${node.id} ${key}`);
        assert.equal(RATIO_STATS.includes(key), !flat.has(key), `${node.id} ${key}`);
      }
    }
  }
});

test('全部装备固有属性的显示单位符合基底定义', () => {
  for (const base of ITEM_BASES) {
    for (const modifier of base.implicits) {
      for (const {id, scale} of modifier.stats) {
        assert.match(STAT_NAMES[id] ?? '', /\p{Script=Han}/u, `${base.english} ${id}`);
        assert.equal(RATIO_STATS.includes(id), scale === .01 || scale === .001, `${base.english} ${id}`);
      }
    }
  }
});

test('装备详情中显示武器局部暴击、附加点伤和小数百分比', () => {
  const state = createGame('ranger', 42);
  const weapon = state.equipment.weapon;
  const read = () => itemDetail(state, weapon, 'weapon', String).html;
  applyBase(weapon, ITEM_BASES.find(base => base.english === 'Harbinger Bow'), () => 0);
  assert.match(read(), /武器暴击几率提高 \+30%/);
  applyBase(weapon, ITEM_BASES.find(base => base.english === 'Quartz Wand'), () => 0);
  assert.match(read(), /攻击与法术附加冰霜伤害下限 \+2<\/span>/);
  const regen = TREE_NODES.find(node => node.pobId === 48109).conditions[0].stats.lifeRegenPct;
  weapon.implicits = [{stat:'lifeRegenPct', value:regen}];
  assert.match(read(), /每秒回复最大生命 \+0\.2%/);
  const helmet=structuredClone(weapon);
  helmet.slot='helmet';
  helmet.weaponType=null;
  applyBase(helmet,ITEM_BASES.find(base=>base.english==='Sorrow Mask'),()=>0);
  assert.match(itemDetail(state,helmet,'helmet',String).html,/额外物理伤害减免 -15%/);
});
