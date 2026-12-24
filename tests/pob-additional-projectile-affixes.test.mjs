import assert from 'node:assert/strict';
import test from 'node:test';
import {ITEM_BASES} from '../src/data/item-base-data.mjs';
import {applyBase} from '../src/items/item-bases.mjs';
import {createGame, generateItem, getStats} from '../src/core/engine.mjs';
import {makePobMod, pobMod, pobModStats, pobModText} from '../src/items/pob-mods.mjs';

const low = () => 0;

for (const {id,influence} of [
  {id:'AdditionalProjectileWeaponInfluence1_',influence:'warlord'},
  {id:'AdditionalArrowsUber1',influence:'elder'},
]) {
  test(`${id} adds one projectile to the existing projectile coverage proxy`, () => {
    const base = ITEM_BASES.find(row => row.english === 'Crude Bow');
    const s = createGame('ranger', 4701);
    s.level = 100;
    s.skillId = 'split';

    const bow = generateItem(s, 100, 'normal', 'weapon', base.weaponType);
    applyBase(bow, base, low);
    bow.rarity = 'rare';
    bow.influences = [influence];
    s.equipment.weapon = bow;

    const before = getStats(s);
    const affix = makePobMod(bow, id, low);
    assert.ok(affix);
    assert.deepEqual(affix.values, []);
    assert.equal(affix.value, 1);
    assert.equal(pobMod(id).lines[0], 'Skills fire an additional Projectile');
    assert.deepEqual(pobModStats(affix).global, {additionalProjectiles:1});
    assert.equal(pobModText(affix), '技能额外投射物 +1');

    bow[pobMod(id).side].push(affix);
    const after = getStats(s);

    assert.equal(after.additionalProjectiles, 1);
    assert.ok(after.packLead > before.packLead);
    assert.ok(after.packLead <= before.packLead + .1 + 1e-9);
    assert.equal(after.typedDamage, before.typedDamage);
    assert.equal(after.dps, before.dps);
  });
}
