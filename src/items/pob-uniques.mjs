import {baseDefinition} from './item-bases.mjs';
import {SKILLS} from '../core/data.mjs';
import {gemColor, socketInfo, validateSockets} from './sockets.mjs';
import {syncUniqueSockets} from './unique-sockets.mjs';
import {POB_UNIQUES} from '../data/pob-unique-data.mjs';
import {uniqueLineStats} from './unique-effects.mjs';
import {ascLineStats} from '../game/ascendancy-effects.mjs';
export {POB_UNIQUES, POB_UNIQUE_SOURCE, POB_UNIQUE_UNSUPPORTED} from '../data/pob-unique-data.mjs';

const byId = new Map(POB_UNIQUES.map(def => [def.id, def]));
const ordinary = POB_UNIQUES.filter(def => !def.restricted);
const byBase = Map.groupBy(ordinary, def => def.baseId);
const bySlot = Map.groupBy(ordinary, def => def.slot);
const slotFor = slot => ['ring1', 'ring2'].includes(slot) ? 'ring' : slot;
const middle = () => .5;
const round = value => Math.round(value * 1e8) / 1e8;
const runtimeMappings = new Map([
  ['#% increased Area of Effect of Aura Skills', {
    keys:['auraAreaPct'], label:'光环技能范围', local:false, scale:.01,
  }],
  ['#% increased Attack Damage against Bleeding Enemies', {
    keys:['attackPct'], label:'对流血敌人的攻击伤害', local:false, scale:.01,
    attackOnly:true, condition:'enemyBleeding',
  }],
]);

function runtimeLine(line) {
  if (line.mapped) return line;
  const pattern = line.text
    .replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, '#')
    .replace(/^(-?\d+(?:\.\d+)?)%/, '#%');
  const mapping = runtimeMappings.get(pattern);
  if (!mapping) return line;
  const numbers = line.ranges.length
    ? line.ranges.map((_, index) => ({index, factor:1}))
    : [{value:Number(line.text.match(/-?\d+(?:\.\d+)?(?=%)/)?.[0])}];
  return {...line, ...mapping, numbers, mapped:true};
}

export function pobUniqueDefinition(itemOrId) {
  return byId.get(typeof itemOrId === 'string' ? itemOrId : itemOrId?.uniqueId);
}

export function pobUniquesFor(baseId, level = 100) {
  return (byBase.get(baseId) ?? []).filter(def => def.dropLevel <= level);
}

export function pobUniquesForSlot(slot, level = 100, weaponType) {
  return (bySlot.get(slotFor(slot)) ?? []).filter(def =>
    def.dropLevel <= level && (!weaponType || weaponType === def.weaponType));
}

function rollLine(line, rng) {
  return line.ranges.map(({min, max, step}) => {
    const count = Math.round((max - min) / step);
    const roll = rng();
    if (!Number.isFinite(roll) || roll < 0 || roll > 1) throw Error('传奇随机值无效。');
    return round(min + Math.min(count, Math.floor(roll * (count + 1))) * step);
  });
}

function checkBase(item, def) {
  if (!def || item.baseId !== def.baseId || item.baseName !== baseDefinition(item)?.name ||
      slotFor(item.slot) !== def.slot || item.weaponType !== def.weaponType) throw Error('传奇装备与基底不匹配。');
  if (!Number.isInteger(item.level) || item.level < def.dropLevel || item.level > 100) throw Error('传奇装备等级无效。');
}

// Base rolls remain intact for validateBase. Unique lines replace the base implicits in combat and tooltips.
export function applyPobUnique(item, definitionOrId, rng = middle) {
  const def = byId.get(typeof definitionOrId === 'string' ? definitionOrId : definitionOrId?.id);
  checkBase(item, def);
  const uniqueValues = def.lines.map(line => rollLine(line, rng));
  delete item.huntId;
  delete item.uniqueTemplate;
  Object.assign(item, {
    rarity:'unique', name:`${def.name} · ${item.baseName}`, uniqueId:def.id, uniqueValues,
    prefixes:[], suffixes:[],
  });
  if (def.flags.includes('Corrupted')) item.corrupted = true;
  if (def.flags.includes('Mirrored')) item.mirrored = true;
  syncUniqueSockets(item);
  return item;
}

export function validatePobUnique(item) {
  const def = pobUniqueDefinition(item);
  checkBase(item, def);
  if (item.rarity !== 'unique' || item.name !== `${def.name} · ${item.baseName}` ||
      item.huntId !== undefined || item.uniqueTemplate !== undefined ||
      !Array.isArray(item.prefixes) || item.prefixes.length || !Array.isArray(item.suffixes) || item.suffixes.length ||
      def.flags.includes('Corrupted') && !item.corrupted || def.flags.includes('Mirrored') && !item.mirrored) {
    throw Error('传奇装备标记或词缀无效。');
  }
  if (!Array.isArray(item.uniqueValues) || item.uniqueValues.length !== def.lines.length) throw Error('传奇词缀数量无效。');
  for (const [index, line] of def.lines.entries()) {
    const values = item.uniqueValues[index];
    if (!Array.isArray(values) || values.length !== line.ranges.length) throw Error('传奇词缀掷值数量无效。');
    for (const [i, {min,max,step}] of line.ranges.entries()) {
      const value = values[i];
      if (!Number.isFinite(value) || value < min || value > max ||
          round(min + Math.round((value - min) / step) * step) !== value) throw Error('传奇词缀掷值超出原作范围。');
    }
  }
  return true;
}

export function rerollPobUnique(item, rng = middle, implicit = false) {
  validatePobUnique(item);
  item.uniqueValues = pobUniqueDefinition(item).lines.map((line, i) =>
    line.implicit === implicit ? rollLine(line, rng) : item.uniqueValues[i]);
  return item;
}

function numbersFor(line, values) {
  return line.numbers.map(number => number.value ?? number.factor * values[number.index]);
}

// Corruption can replace implicits. Keep the original indices for the saved explicit rolls.
function replacedImplicit(item, line) {
  return line.implicit && item.corruptionMods?.length > 0;
}

function recentActive(s, line) {
  const age = s.elapsed - s.recent?.[line.recent];
  return age >= 0 && age < line.seconds;
}

function hasInfluence(item, influence) {
  return item?.influences?.includes(influence) || pobUniqueDefinition(item)?.flags.includes(`${influence[0].toUpperCase()}${influence.slice(1)} Item`);
}

// The active skill and its manual supports occupy the linked main group.
function emptySockets(s, item) {
  if (!item.sockets) return [];
  validateSockets(item);
  const colors = item.sockets.colors;
  const occupied=new Set(item.sockets.gemIds.flatMap((gemId,index)=>gemId===null?[]:[index]));
  if (item !== s?.equipment?.[s?.socketSlot]) return colors.filter((_,index)=>!occupied.has(index));
  const layout = socketInfo(s);
  if (layout.mainOK) {
    occupied.add(0);
    for (const index of layout.activeSocketIndexes) occupied.add(index);
  }
  return colors.filter((_,index)=>!occupied.has(index));
}

function effectCount(line, item, s, isAttack) {
  if (line.attackOnly && !isAttack) return 0;
  const tags = SKILLS.find(skill => skill.id === s?.skillId)?.tags;
  if (line.meleeOnly && !tags?.includes('近战')) return 0;
  if (line.spellOnly) {
    if (!tags?.includes('法术') || tags.includes('召唤')) return 0;
  }
  if (line.recent && (!s || recentActive(s, line) === Boolean(line.negateRecent))) return 0;
  if (!line.condition) return 1;
  if (!s) return 0;
  if (line.charge) {
    const count = s.charges?.enabled ? s.charges.stacks[line.charge].length : 0;
    if (line.condition === 'perCharge') return count;
    if (line.condition === 'noCharges') return Number(count === 0);
    if (line.condition === 'hasCharge') return Number(count > 0);
    return Number(count > 0 && count === s.charges.cap[line.charge]);
  }
  const equipment = s.equipment ?? {};
  switch (line.condition) {
    case 'enemyBleeding': return Number(s.enemy?.ailments?.some(ailment =>
      ailment.kind === 'bleed' && ailment.remaining > 0));
    case 'enemyIgnited': return Number(s.enemy?.ailments?.some(ailment =>
      ailment.kind === 'ignite' && ailment.remaining > 0));
    case 'level': return Math.floor((s.level ?? 0) / (line.perLevels ?? 1));
    case 'main': return Number(item === equipment.weapon);
    case 'off': return Number(item === equipment.offhand);
    case 'attack': return Number(!!isAttack);
    case 'offAttack': return Number(!!isAttack && item === equipment.offhand);
    case 'dual': return Number(!!equipment.weapon?.weaponType && !!equipment.offhand?.weaponType);
    case 'shield': return Number(baseDefinition(equipment.offhand)?.type === 'Shield');
    case 'emptyOffhand': return Number(!equipment.offhand);
    case 'recentWarcry': return Number(s.warcries?.recent.length > 0);
    case 'magicLeftRing': return Number(equipment.ring1?.rarity === 'magic');
    case 'leftRing': return Number(item === equipment.ring1);
    case 'rightRing': return Number(item === equipment.ring2);
    case 'oppositeRing': {
      const opposite = item === equipment.ring1 ? equipment.ring2 : item === equipment.ring2 ? equipment.ring1 : null;
      return Number(!!hasInfluence(opposite, line.influence));
    }
    case 'influenceCount': return Object.values(equipment).filter(gear => hasInfluence(gear, line.influence)).length;
    case 'weaponType': return Number([equipment.weapon, equipment.offhand].some(weapon => weapon?.weaponType === line.weaponType));
    case 'minionFamily': {
      const family = SKILLS.find(skill => skill.id === s.skillId)?.effects?.minion?.family;
      return Number(line.minionFamilies?.includes(family));
    }
    case 'weaponAttack': return isAttack ? [equipment.weapon, equipment.offhand].filter(gear => gear?.weaponType === line.weaponType).length /
      (equipment.offhand?.weaponType ? 2 : 1) : 0;
    case 'socketColor': return item.sockets?.colors.filter(color => color === line.color).length ?? 0;
    case 'emptySockets': return emptySockets(s, item).length;
    case 'emptyColor': return Object.values(equipment).filter(gear => gear?.sockets)
      .reduce((sum, gear) => sum + emptySockets(s, gear).filter(color => color === line.color).length, 0);
    case 'socketedGems': return (item.sockets?.colors.length ?? 0) - emptySockets(s, item).length;
    case 'mapMods': return s.activeMap?.item.mods.length ?? 0;
    case 'allCorrupted': return Number(Object.values(equipment).every(gear => !gear || gear.corrupted));
    case 'noneCorrupted': return Number(!Object.values(equipment).some(gear => gear?.corrupted));
    case 'bowAttack': return Number(isAttack && equipment.weapon?.weaponType === 'bow');
    case 'spell': {
      const tags = SKILLS.find(skill => skill.id === s.skillId)?.tags;
      return Number(!!tags?.includes('法术') && !tags.includes('召唤'));
    }
    case 'uniqueCount': return Object.values(equipment).filter(gear => gear?.rarity === 'unique').length;
    case 'hasNormal': return Number(Object.values(equipment).some(gear => gear?.rarity === 'normal'));
    case 'corruptedCount': return Object.values(equipment).filter(gear => gear?.corrupted).length;
    case 'uncorruptedCount': return Object.values(equipment).filter(gear => gear && !gear.corrupted).length;
    default: return 0;
  }
}

export function pobUniqueStats(item, s, isAttack) {
  const result = {local:{}, global:{}};
  const def = pobUniqueDefinition(item);
  if (!def) return result;
  if (item.sockets !== undefined) validateSockets(item);
  for (const [i, sourceLine] of def.lines.entries()) {
    const line = runtimeLine(sourceLine);
    if (!line.mapped) {
      // Lines the generator did not map: exact-effect mapping by text,
      // with rolled range values substituted. Cut/flavour lines do nothing.
      let text = line.text;
      const rolled = item.uniqueValues?.[i] || [];
      line.ranges.forEach((r, j) => { text = text.replace(/\([\d.]+-[\d.]+\)/, String(rolled[j] ?? (r.min + r.max) / 2)); });
      let extra = uniqueLineStats(text) || ascLineStats(text);
      // Conditional lines only apply while their condition holds.
      if (extra && /during any Flask Effect/i.test(text)) {
        const flaskActive = (s?.flasks || []).some(slot => slot.activeUntil > (s?.elapsed || 0));
        if (!flaskActive) extra = null;
      }
      if (extra && !extra.cut && !extra.flavour) {
        for (const [k, v] of Object.entries(extra)) {
          if (typeof v === 'number' && !['restriction','flavour','cut'].includes(k)) result.global[k] = round((result.global[k] ?? 0) + v);
        }
      }
      continue;
    }
    if (line.socketRule || line.attribute || line.life || line.blockOverride || replacedImplicit(item, line)) continue;
    if (line.charge && s?.charges?.enabled) result.global.usesChargeScaling = 1;
    const count = effectCount(line, item, s, isAttack);
    if (!count) continue;
    const stats = line.local ? result.local : result.global;
    const values = numbersFor(line, item.uniqueValues[i]);
    for (const [j, key] of line.keys.entries()) {
      const value = values[line.paired ? j % 2 : j] ?? values[0];
      stats[key] = round((stats[key] ?? 0) + value * line.scale * count);
    }
  }
  return result;
}

export function pobOnslaughtSources(s) {
  const sources = {permanent:false,effect:0,evasion:0,chillAvoidance:0,procs:[]};
  for (const item of Object.values(s?.equipment ?? {})) {
    const def = pobUniqueDefinition(item);
    if (!def) continue;
    for (const [index,line] of def.lines.entries()) {
      if (replacedImplicit(item,line)) continue;
      if (line.keys?.includes('onslaughtPermanent')) sources.permanent = true;
      if (line.keys?.includes('onslaughtEffectPct')) sources.effect += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.keys?.includes('onslaughtEvasionPct')) sources.evasion += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.keys?.includes('onslaughtChillAvoidance')) sources.chillAvoidance += numbersFor(line,item.uniqueValues[index])[0] * line.scale;
      if (line.onslaughtEvent) sources.procs.push({event:line.onslaughtEvent,duration:line.onslaughtDuration,perEndurance:line.onslaughtPerEndurance,chance:line.onslaughtChance??1});
    }
  }
  return sources;
}

export function hasConditionalOnslaught(s, condition) {
  for (const item of Object.values(s?.equipment ?? {})) {
    const def = pobUniqueDefinition(item);
    if (def?.lines.some(line => line.onslaughtCondition === condition && !replacedImplicit(item,line))) return true;
  }
  return false;
}

// Attribute-derived damage must enter the base packets. Armour, evasion and
// accuracy need their final multipliers before their own modifiers can resolve.
export function applyUniqueAttributes(result, s, shieldDefences) {
  for (const item of Object.values(s.equipment)) {
    const def = pobUniqueDefinition(item);
    if (!def?.recent || result.minionShield && item === s.equipment.offhand) continue;
    for (const index of def.recent) {
      const line = def.lines[index];
      if (replacedImplicit(item, line)) continue;
      const checks = result.recentChecks ??= [];
      if (!checks.some(check => check.key === line.recent && check.seconds === line.seconds)) {
        checks.push({key:line.recent, seconds:line.seconds, active:recentActive(s, line)});
      }
    }
  }
  applyScaling(result, s, 'attributes', shieldDefences);
}

export function applyUniqueLifeConditions(result, s) {
  applyScaling(result, s, 'lifeConditions');
}

export function applyUniqueDefences(result, s) {
  applyScaling(result, s, 'defences');
}

function scalingAmount(line, result, shield) {
  if (line.life) return 1;
  if (line.shield) return line.attribute === 'block' ? round((shield?.block || 0) * 100) : shield?.[line.attribute];
  if (line.compareTo) return Number(result[line.attribute] > result[line.compareTo]);
  switch (line.attribute) {
    case 'lowestDefence': return Math.min(result.armor, result.evasionRating);
    case 'totalAttributes': return result.strength + result.dexterity + result.intelligence;
    case 'lowestAttribute': return Math.min(result.strength, result.dexterity, result.intelligence);
    case 'lowestLifeMana': return Math.min(result.fullLife, result.maxMana);
    case 'lightRadius': return round(result.lightRadiusPct * 100);
    case 'positiveLightRadius': return Math.max(0, round(result.lightRadiusPct * 100));
    case 'energyShield': return Math.floor(result.energyShield);
    case 'higherDexterity': return Number(result.dexterity > result.intelligence);
    case 'block': return round(Math.min(.9, .75 + (result.maxBlock || 0), result.block) * 100);
    default: return result[line.attribute];
  }
}

function applyScaling(result, s, phase, shieldDefences) {
  const tags = SKILLS.find(skill => skill.id === s.skillId)?.tags ?? [];
  const isAttack = tags.includes('攻击');
  for (const item of Object.values(s.equipment)) {
    const def = pobUniqueDefinition(item);
    if (!def?.[phase] || result.minionShield && item === s.equipment.offhand) continue;
    for (const i of def[phase]) {
      const line = def.lines[i];
      const weight = effectCount(line, item, s, isAttack);
      if (!weight || replacedImplicit(item, line)) continue;
      if (line.skillTag && !tags.includes(line.skillTag)) continue;
      if (line.blockOverride) {
        const key = line.keys[0];
        const cap = key === 'block' ? result.maxBlock : result.maxSpellBlock;
        result[key] = line.blockOverride === 'none' ? 0 : Math.min(.9, .75 + (cap || 0));
        continue;
      }
      const values = numbersFor(line, item.uniqueValues[i]);
      if (line.life) {
        result.uniqueLifeChecks ??= {low:!!result.onLowLife, full:s.playerHp >= result.maxHp};
        if (!result.uniqueLifeChecks[line.life]) continue;
      }
      const amount = scalingAmount(line, result, shieldDefences);
      if (!amount) continue;
      const cap = line.capped ? values.pop() : Infinity;
      const divisor = line.proportional || line.life || line.perUnit ? 1 : values.pop();
      const count = line.threshold ? Number(amount >= divisor) : Math.floor(amount / divisor);
      if (!count) continue;
      const handWeight = line.withWeapon && result.dualWielding ? .5 : weight;
      for (const [index, key] of line.keys.entries()) {
        const value = Math.min(cap, (values[index] ?? values[0]) * count) * line.scale;
        const added = (line.proportional ? Math.floor(value) : value) * handWeight;
        if (key === 'lessDamageTaken') result[key] = 1 - (1 - (result[key] || 0)) * (1 - added);
        else result[key] = (result[key] ?? 0) + added;
      }
    }
  }
}

function rolledText(line, values) {
  if (line.flag) return `${line.local ? '本地·' : ''}${line.label}`;
  if (!line.mapped) {
    let index = 0;
    const text = line.text.replace(/\(-?\d+(?:\.\d+)?--?\d+(?:\.\d+)?\)/g, () => String(values[index++]));
    return `${text.replaceAll('+-', '-')}（未生效）`;
  }
  const numbers = numbersFor(line, values);
  if (line.capped) numbers.pop();
  if (line.perLevels || line.timeInText || line.attribute && !line.proportional && !line.perUnit) numbers.pop();
  const value = numbers[0] * Math.sign(line.scale);
  const amount = numbers.length > 1 ? numbers.join('–') : `${value > 0 ? '+' : ''}${value}${Math.abs(line.scale) === .01 ? '%' : ''}`;
  return `${line.local ? '本地·' : ''}${line.label} ${amount}`;
}

export function pobUniqueLines(item) {
  const def = pobUniqueDefinition(item);
  if (!def) return [];
  return def.lines.flatMap((sourceLine, index) => {
    const line = runtimeLine(sourceLine);
    return replacedImplicit(item, line) ? [] : [{
    text:rolledText(line, item.uniqueValues[index]), original:line.text,
    implicit:line.implicit, mapped:line.mapped,
  }];
  });
}
