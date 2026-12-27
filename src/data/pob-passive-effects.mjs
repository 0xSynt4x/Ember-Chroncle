import {baseDefinition} from '../items/item-bases.mjs';
import {anyFlaskEffectActive} from '../items/flasks.mjs';

const ONE_HANDED_MELEE_TYPES = ['claw', 'dagger', 'sword', 'axe', 'mace',
  'sceptre'];
function matchesWeapon(modifier, item, base) {
  if (!item) return false;
  if (modifier.twoHanded !== undefined && base?.twoHanded !== modifier.twoHanded) return false;
  if (!modifier.weapons) return true;
  if (modifier.weapons.includes(base?.weaponType ?? item.weaponType)) return true;
  // Varunastra counts as all one handed melee weapon types.
  return item.uniqueId?.endsWith('/Varunastra')
    && modifier.weapons.some(type => ONE_HANDED_MELEE_TYPES.includes(type));
}
// Rigwald's Curse: claw modifiers also apply to unarmed melee attacks,
// split by the three lines (damage / attack speed / critical chance).
const RIGWALD_DAMAGE_KEYS = new Set(['physicalAttackPct', 'attackPct',
  'poisonPct', 'bleedPct', 'ignitePct', 'critMulti', 'elementalPenetration',
  'coldPenetration', 'lightningPenetration', 'firePenetration']);
function rigwaldKeys(modifier, state, skill, stats) {
  if (state.equipment.weapon || !modifier.weapons?.includes('claw')
      || !skill?.tags?.includes('近战')) return null;
  return Object.keys(modifier.stats).filter(key =>
    (stats?.rigwaldClawDamageToUnarmed && RIGWALD_DAMAGE_KEYS.has(key))
    || (stats?.rigwaldClawAttackSpeedToUnarmed && key === 'attackSpeed')
    || (stats?.rigwaldClawCritToUnarmed && key === 'critChancePct'));
}

// The engine also uses these predicates to invalidate cached combat stats.
export function passiveCombatCondition(condition, state, stats) {
  const enemy = state.enemy;
  switch (condition) {
    case 'leeching':
      return ['life','mana','energyShield'].some(resource => state.leech?.[resource]?.some(instance =>
        instance.remaining > 1e-9 && instance.rate > 1e-9 && instance.time > 1e-9) === true);
    case 'leechingEnergyShield':
      return state.leech?.energyShield?.some(instance =>
        instance.remaining > 1e-9 && instance.rate > 1e-9 && instance.time > 1e-9) === true;
    case 'enemyMaimed': return enemy?.hp > 0 && enemy.maimUntil > state.elapsed;
    case 'enemyHindered': return enemy?.hp > 0 && enemy.hinderedUntil > state.elapsed;
    case 'enemyUnique': return enemy?.hp > 0 && enemy.isBoss === true;
    case 'enemyAilmented': return enemy?.hp > 0 && ((enemy.chillTime > 0 && enemy.chill > 0) ||
      (enemy.shockTime > 0 && enemy.shock > 0) || enemy.frozen > 0 ||
      enemy.maimUntil > state.elapsed || enemy.hinderedUntil > state.elapsed ||
      enemy.ailments?.some(ailment => ailment.remaining > 0 && ailment.rate > 0) === true);
    case 'killedFiveRecently':
      return (state.recentKills || []).filter(at => state.elapsed - at < 4).length >= 5;
    case 'enemyShocked': return enemy?.hp > 0 && enemy.shockTime > 0 && enemy.shock > 0;
    case 'enemyBlinded': return enemy?.hp > 0 && enemy.blindUntil > state.elapsed;
    case 'enemyChilled': return enemy?.hp > 0 && enemy.chillTime > 0 && enemy.chill > 0;
    case 'enemyIgnitedOrChilled':
      return enemy?.hp > 0 && ((enemy.chillTime > 0 && enemy.chill > 0) ||
        enemy.ailments?.some(ailment => ailment.kind === 'ignite' && ailment.remaining > 0 && ailment.rate > 0) === true);
    case 'enemyShockedOrFrozen':
      return enemy?.hp > 0 && ((enemy.shockTime > 0 && enemy.shock > 0) || enemy.frozen > 0);
    case 'enemyPoisoned':
      return enemy?.hp > 0 && enemy.ailments?.some(ailment =>
        ailment.kind === 'poison' && ailment.remaining > 0 && ailment.rate > 0) === true;
    case 'enemyBleeding':
      return enemy?.hp > 0 && enemy.ailments?.some(ailment =>
        ailment.kind === 'bleed' && ailment.remaining > 0 && ailment.rate > 0) === true;
    case 'enemyFullLife': return enemy?.hp > 0 && enemy.maxHp > 0 && enemy.hp >= enemy.maxHp;
    case 'enemyLowLife': return enemy?.hp > 0 && enemy.maxHp > 0 && enemy.hp <= enemy.maxHp * .5;
    case 'playerFullLife': return stats?.fullLife > 0 && state.playerHp >= stats.fullLife;
    case 'playerLowLife': return stats?.fullLife > 0 && !stats.chaosImmune && state.playerHp > 0 && state.playerHp <= stats.fullLife * .5;
    case 'playerFullEnergyShield': return stats?.barrierMax > 0 && state.barrier >= stats.barrierMax;
    case 'hasNearbyAlly': return state.allies?.units?.some(unit => unit.hp > 0) === true;
    case 'anyFlaskEffect': return anyFlaskEffectActive(state);
    case 'enemyTaunted': return enemy?.hp > 0 && enemy.tauntUntil > state.elapsed;
    case 'fortified': return state.fortifyTimer > 0;
    case 'enemyCursed': return enemy?.hp > 0 &&
      Object.values(enemy.curseGems || {}).some(entry => entry.until > state.elapsed);
    case 'enemyRareOrUnique': return enemy?.hp > 0 &&
      (enemy.isBoss === true || enemy.rarity === 'rare' || enemy.pack?.leaderAlive === true);
    case 'enemyPoisoned5': return enemy?.hp > 0 &&
      (enemy.ailments?.filter(ailment => ailment.kind === 'poison'
        && ailment.remaining > 0 && ailment.rate > 0).length || 0) >= 5;
    case 'playerHasEnergyShield': return state.barrier > 0;
    default: throw new Error(`Unknown passive combat condition: ${condition}`);
  }
}

// Generated conditions live on individual modifiers. A mixed node may grant
// permanent stats and several independently gated effects.
export function passiveStats(node, state, skill, stats) {
  if (!node?.conditions?.length) return node?.stats;
  const {weapon, offhand} = state.equipment;
  const main = weapon && baseDefinition(weapon);
  const secondary = offhand && baseDefinition(offhand);
  const hasShield = secondary?.type === 'Shield';
  const dualWield = (weapon && offhand?.slot === 'weapon') || stats?.hollowPalmUnencumbered === true;
  const result = {...node.stats};
  for (const modifier of node.conditions) {
    const rigwald = rigwaldKeys(modifier, state, skill, stats);
    if (modifier.weapons || modifier.twoHanded !== undefined) {
      // Both restrictions must match one hand. Two matches still grant the modifier only once.
      if (!rigwald?.length && !matchesWeapon(modifier, weapon, main) && !(dualWield && matchesWeapon(modifier, offhand, secondary))) continue;
    }
    if (modifier.dualWield && !dualWield) continue;
    if (modifier.differentWeaponTypes) {
      const mainType = main?.weaponType ?? weapon?.weaponType;
      const offType = secondary?.weaponType ?? offhand?.weaponType;
      if (!dualWield || !mainType || !offType || mainType === offType) continue;
    }
    if (modifier.maxCharge) {
      if (!state.charges?.enabled) continue;
      const cap = state.charges.cap[modifier.maxCharge];
      if (!(cap > 0) || state.charges.stacks[modifier.maxCharge].length < cap) continue;
    }
    if (modifier.dualWieldOrShield && !dualWield && !hasShield) continue;
    if (modifier.shield && !hasShield) continue;
    if (modifier.staffOrShield && !hasShield && (main?.weaponType ?? weapon?.weaponType) !== 'staff') continue;
    if (modifier.tags && !modifier.tags.every(tag => skill.tags.includes(tag))) continue;
    if (modifier.stance && state.stance !== modifier.stance) continue;
    if (modifier.combat && !passiveCombatCondition(modifier.combat, state, stats)) continue;
    if (modifier.recent) {
      const age = state.elapsed - state.recent?.[modifier.recent];
      const active = age >= 0 && age < (modifier.recentSeconds ?? 4);
      if (modifier.negateRecent ? active : !active) continue;
    }
    let stacks = 1;
    if (modifier.perCharge) {
      if (!state.charges?.enabled) continue;
      stacks = state.charges.stacks[modifier.perCharge].length;
      if (!stacks) continue;
    }
    for (const [key, value] of Object.entries(modifier.stats)) {
      if (rigwald && !rigwald.includes(key)
          && !matchesWeapon(modifier, weapon, main)) continue;
      let total = value * stacks;
      if (modifier.capPct !== undefined && value > 0)
        total = Math.min(total, modifier.capPct);
      result[key] = (result[key] || 0) + total;
    }
  }
  return result;
}
