import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, serializeGame, deserializeGame} from '../src/core/engine.mjs';
import {applyBase, ITEM_BASES} from '../src/items/item-bases.mjs';
import {makePobMod, pobModsForItem} from '../src/items/pob-mods.mjs';
import {POB_UNIQUES, applyPobUnique} from '../src/items/pob-uniques.mjs';
import {gearStats} from '../src/items/equipment-stats.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {catalystEnhancedValue, beastCraft, createLeagueState} from '../src/game/league-panels.mjs';

function fixture() {
  const s = createGame('witch', 7);
  s.level = 100;
  const candidate = (english, slot) => {
    const base = ITEM_BASES.find(b => b.english === english);
    const item = generateItem(s, 100, 'rare',
      slot || (base.slot === 'ring' ? 'ring1' : base.slot), base.weaponType);
    applyBase(item, base, () => .999);
    item.level = 100; item.rarity = 'rare';
    item.prefixes = []; item.suffixes = [];
    s.inventory.push(item);
    return item;
  };
  // Affix of the given group with an exact raw roll (display units).
  const affix = (item, group, value) => {
    const def = pobModsForItem(item).filter(d => d.group === group).at(-1);
    assert.ok(def, group);
    const mod = makePobMod(item, def.id, () => 0);
    mod.values = mod.values.map(() => value);
    return mod;
  };
  const card = item => itemDetail(s, item, null, String).html
    .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  return {s, candidate, affix, card};
}

test('quality adds with local increased modifiers, never multiplies', () => {
  const {s, candidate, affix, card} = fixture();
  // Armour: flat 1000, local +91%, quality 20 -> 1000 * 2.11 = 2110
  // (the old multiplicative formula gave 2292).
  const body = candidate('Astral Plate', 'body');
  body.base.armor = 1000; body.defenseRoll = 1; body.quality = 20;
  body.prefixes = [affix(body, 'LocalPhysicalDamageReductionRatingPercent', 91)];
  assert.equal(gearStats(body, s, true).global.armor, 2110);
  assert.match(card(body), /护甲： 2,110/);
  // Weapon: local +179%, quality 20 -> scale 2.99, not 3.348.
  const bow = candidate('Crude Bow', 'weapon');
  bow.quality = 20;
  bow.prefixes = [affix(bow, 'LocalPhysicalDamagePercent', 179)];
  const props = gearStats(bow, s, true).properties.weapon;
  assert.ok(Math.abs(props.physicalMin - 5 * 2.99) < 1e-9, props.physicalMin);
  assert.ok(Math.abs(props.physicalMax - 13 * 2.99) < 1e-9, props.physicalMax);
  // A quality enchant replaces the quality bonus instead of stacking:
  // armour keeps only the local +91%.
  body.qualityEnchant = {type:'life'};
  assert.ok(Math.abs(gearStats(body, s, true).global.armor - 1910) < 1e-9);
  assert.equal(gearStats(body, s, true).global.maxHp, 10);
});

test('catalyst enhancement floors the bonus in raw units', () => {
  assert.equal(catalystEnhancedValue(48, 20), 57); // not 57.6
  assert.equal(catalystEnhancedValue(79, 20), 94); // not 94.8
  assert.equal(catalystEnhancedValue(1, 20), 1); // +1 gem level stays +1
  assert.equal(catalystEnhancedValue(0.4, 20), 0.4); // fractional mods survive
});

test('catalyst display and settlement agree: quality line, implicit, explicits', () => {
  const {s, candidate, affix, card} = fixture();
  const ring = candidate('Coral Ring'); // implicit +30 life at max roll
  ring.implicits[0].value = 30; ring.implicit = ring.implicits[0];
  ring.prefixes = [affix(ring, 'IncreasedLife', 79), affix(ring, 'IncreasedMana', 73)];
  ring.suffixes = [affix(ring, 'FireResistance', 48)];
  // Fertile enhances life AND mana (explicit + implicit), not resistance.
  ring.catalyst = {id:'fertile', tag:'life', quality:20};
  let stats = gearStats(ring, s, true).global;
  assert.equal(stats.maxHp, 36 + 94);
  assert.equal(stats.bonusMana, 87);
  assert.equal(stats.fireResistance, .48);
  let text = card(ring);
  assert.match(text, /品质（生命与魔力词缀）： \+20%/);
  assert.match(text, /最大生命 \+36/);
  assert.match(text, /最大生命 \+94/);
  assert.match(text, /最大魔力 \+87/);
  assert.match(text, /火焰抗性 \+48%/);
  // Prismatic enhances the resistance, floored: 48 -> 57 in both.
  ring.catalyst = {id:'prismatic', tag:'resistance', quality:20};
  stats = gearStats(ring, s, true).global;
  assert.equal(stats.fireResistance, .57);
  assert.equal(stats.maxHp, 30 + 79);
  text = card(ring);
  assert.match(text, /品质（抗性词缀）： \+20%/);
  assert.match(text, /火焰抗性 \+57%/);
  assert.match(text, /最大生命 \+79/);
});

test('catalyst tag sets: tempering defences, noxious physical/chaos damage, turbulent elemental damage', () => {
  const {s, candidate, affix, card} = fixture();
  const ring = candidate('Coral Ring');
  ring.prefixes = [affix(ring, 'EnergyShield', 40)];
  ring.catalyst = {id:'tempering', tag:'defences', quality:20};
  assert.equal(gearStats(ring, s, true).global.energyShield, 48);
  assert.match(card(ring), /最大能量护盾 \+48/);

  const amulet = candidate('Coral Amulet', 'amulet');
  const addedPhysical = affix(amulet, 'PhysicalDamage', 10);
  addedPhysical.values = [10, 20];
  const addedFire = affix(amulet, 'FireDamage', 10);
  addedFire.values = [10, 20];
  amulet.prefixes = [addedPhysical, addedFire];
  amulet.suffixes = [affix(amulet, 'FireResistance', 48)];
  amulet.catalyst = {id:'noxious', tag:'physical_damage', quality:20};
  let stats = gearStats(amulet, s, true).global;
  assert.equal(stats.attackMin, 12);
  assert.equal(stats.attackMax, 24);
  assert.equal(stats.attackFireMin, 10);
  assert.match(card(amulet), /品质（物理与混沌伤害词缀）： \+20%/);
  // Turbulent is elemental DAMAGE: added fire scales, fire
  // resistance and added physical do not.
  amulet.catalyst = {id:'turbulent', tag:'elemental_damage', quality:20};
  stats = gearStats(amulet, s, true).global;
  assert.equal(stats.attackFireMin, 12);
  assert.equal(stats.attackFireMax, 24);
  assert.equal(stats.attackMin, 10);
  assert.equal(stats.fireResistance, .48);
});

test('unique jewellery takes catalyst quality, rolled and fixed lines', () => {
  const {s, card} = fixture();
  const unique = (english, catalyst) => {
    const def = POB_UNIQUES.find(d => d.english === english);
    const item = generateItem(s, 100, 'unique',
      def.slot === 'ring' ? 'ring1' : def.slot, def.weaponType, def.id);
    applyPobUnique(item, def.id, () => .999);
    item.catalyst = catalyst;
    s.inventory.push(item);
    return item;
  };
  // Astramentis: implicit +16 and explicit +100 all attributes,
  // intrinsic 20% -> +19 and +120 in settlement and on the card.
  const astramentis = unique('Astramentis', {id:'intrinsic', tag:'attribute', quality:20});
  assert.equal(gearStats(astramentis, s, true).global.allAttributes, 139);
  assert.match(card(astramentis), /全属性 \+19/);
  assert.match(card(astramentis), /全属性 \+120/);
  // The Anvil: tempering scales rolled block/armour; accelerating
  // scales the fixed reduced-speed lines (magnitude up, as original).
  const anvil = unique('The Anvil', {id:'tempering', tag:'defences', quality:20});
  let stats = gearStats(anvil, s, true).global;
  assert.equal(stats.block, .18);
  assert.equal(stats.armor, 600);
  assert.match(card(anvil), /护甲 \+600/);
  anvil.catalyst = {id:'accelerating', tag:'speed', quality:20};
  stats = gearStats(anvil, s, true).global;
  assert.ok(Math.abs(stats.attackSpeed + .12) < 1e-9);
  assert.ok(Math.abs(stats.castSpeed + .12) < 1e-9);
  assert.match(card(anvil), /攻击速度降低 12%/);
  assert.match(card(anvil), /施法速度降低 12%/);
});

test('corruption implicit takes catalyst quality; belt catalyst never settles or shows', () => {
  const {s, candidate, affix, card} = fixture();
  const ring = candidate('Coral Ring');
  ring.corrupted = true;
  ring.corruptionMods = [{id:'V2GlobalCriticalStrikeMultiplierRingCorrupted', values:[20]}];
  ring.catalyst = {id:'unstable', tag:'critical', quality:20};
  assert.equal(gearStats(ring, s, true).global.critMulti, .24);
  assert.match(card(ring), /暴击伤害倍率 \+24%/);
  // A stored belt catalyst (pre-fix save) is inert.
  const belt = candidate('Heavy Belt', 'belt');
  belt.prefixes = [affix(belt, 'IncreasedLife', 99)];
  belt.catalyst = {id:'fertile', tag:'life', quality:20};
  assert.equal(gearStats(belt, s, true).global.maxHp, 99);
  assert.doesNotMatch(card(belt), /品质（/);
});

test('beast 30% quality: jewellery refused, armour round-trips through save/load', () => {
  const {s, candidate, card} = fixture();
  const ring = candidate('Coral Ring');
  const state = createLeagueState({
    beasts:[{id:'b1', kind:'craicic-vassal', level:100}], inventory:[ring]});
  assert.equal(beastCraft(state, {item:ring, craftId:'corrupt-quality-30'}).ok, false);
  assert.equal(state.beasts.length, 1, 'refusal keeps the beast');
  assert.equal(ring.quality, 0);
  const quiver = candidate('Serrated Arrow Quiver', 'offhand');
  assert.equal(beastCraft(state, {item:quiver, craftId:'corrupt-quality-30'}).ok, false);
  assert.equal(state.beasts.length, 1);
  // Legacy generic quality stamped on jewellery is never displayed.
  ring.quality = 30;
  assert.doesNotMatch(card(ring), /品质： \+30%/);
  ring.quality = 0;
  const body = candidate('Astral Plate', 'body');
  const state2 = createLeagueState({
    beasts:[{id:'b2', kind:'craicic-vassal', level:100}], inventory:[body]});
  assert.ok(beastCraft(state2, {item:body, craftId:'corrupt-quality-30'}).ok);
  assert.equal(body.quality, 30);
  const restored = deserializeGame(serializeGame(s));
  const loaded = restored.inventory.find(item => item.id === body.id);
  assert.equal(loaded.quality, 30);
  assert.equal(loaded.corrupted, true);
});
