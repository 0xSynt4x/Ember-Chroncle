import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,deserializeGame,generateItem,getStats,perform,serializeGame} from '../src/core/engine.mjs';
import {applyBase,basesFor} from '../src/items/item-bases.mjs';
import {gemAddedDamageEffectiveness} from '../src/skills/gem-levels.mjs';
import {makePobMod} from '../src/items/pob-mods.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';
import {createGemInstance} from '../src/skills/gem-instances.mjs';
import {createSocketLayout} from '../src/items/socket-layout.mjs';

function equipGemGroup(state, skillId, supportIds = []) {
  const socketCount = Math.max(2, supportIds.length + 1);
  state.equipment.weapon.sockets = createSocketLayout(
    Array(socketCount).fill('白'),
    [Array.from({length:socketCount}, (_, index) => index)],
  );
  for (const [index, definitionId] of [skillId, ...supportIds].entries()) {
    const instance = createGemInstance(state, definitionId);
    const result = perform(state, 'gem-socket', {slot:'weapon', index, id:instance.id});
    assert.ok(result.ok, result.message);
  }
}

function compareAffix(skillId,slot,modId,side='prefixes'){
  const s=createGame(skillId==='heavy'?'warrior':'witch',713);
  s.level=100;
  equipGemAttributes(s);
  const item=generateItem(s,60,'normal',slot,slot==='weapon'?'wand':undefined);
  if(slot==='weapon')applyBase(item,basesFor(slot,'wand').find(b=>b.english==='Calling Wand'));
  s.inventory.push(item);
  const equipped=perform(s,'equip',{id:item.id,slot});
  assert.ok(equipped.ok,equipped.message);
  equipGemGroup(s, skillId);
  const base=getStats(s);
  item.rarity='magic';
  const mod=makePobMod(item,modId,()=>.99999);
  item[side].push(mod);
  const restored=deserializeGame(serializeGame(s));
  assert.deepEqual(restored.equipment[slot][side],[mod]);
  return {base,boosted:getStats(restored)};
}

function assertSameOutput({base,boosted}){
  assert.equal(boosted.damage,base.damage);
  assert.equal(boosted.dps,base.dps);
}

test('attack speed changes attack cadence without changing spell cadence',()=>{
  const attack=compareAffix('heavy','ring1','IncreasedAttackSpeed1','suffixes');
  assert.ok(attack.boosted.interval<attack.base.interval);
  assert.equal(attack.boosted.attackSpeed,attack.base.attackSpeed+.07);
  const spell=compareAffix('fireball','ring1','IncreasedAttackSpeed1','suffixes');
  assert.equal(spell.boosted.interval,spell.base.interval);
  assertSameOutput(spell);
});

test('spell damage increases direct spells while minion damage increases summon output',()=>{
  const spell=compareAffix('fireball','amulet','SpellDamage4');
  assert.equal(spell.boosted.spellDamagePct,spell.base.spellDamagePct+.22);
  assert.ok(spell.boosted.dps>spell.base.dps);
  assertSameOutput(compareAffix('summon','amulet','SpellDamage4'));
  const minion=compareAffix('summon','weapon','MinionDamageOnWeapon1');
  assert.equal(minion.boosted.minionPct,minion.base.minionPct+.19);
  assert.ok(minion.boosted.dps>minion.base.dps);
});

test('flat attack damage applies to attacks and leaves spells and summons unchanged',()=>{
  const {base,boosted}=compareAffix('heavy','ring1','AddedPhysicalDamage6');
  const addedDamage=12*gemAddedDamageEffectiveness('heavy',1)*(1+base.damagePct);
  assert.ok(Math.abs(boosted.damage-base.damage-addedDamage)<.001);
  assert.ok(boosted.dps>base.dps);
  for(const skill of ['fireball','summon'])assertSameOutput(compareAffix(skill,'ring1','AddedPhysicalDamage6'));
});

test('flat fire damage uses separate spell and attack affixes and neither applies to summoned minions',()=>{
  const spell=compareAffix('fireball','weapon','SpellAddedFireDamage1');
  assert.ok(spell.boosted.dps>spell.base.dps);
  const attack=compareAffix('heavy','ring1','AddedFireDamage7');
  assert.ok(attack.boosted.dps>attack.base.dps);
  assertSameOutput(compareAffix('fireball','ring1','AddedFireDamage7'));
  assertSameOutput(compareAffix('summon','ring1','AddedFireDamage7'));
  assertSameOutput(compareAffix('summon','weapon','SpellAddedFireDamage1'));
});
