// Enemy damage-source tags (2026-12-27 user-approved batch): every
// enemy attack is tagged by creature kind (ghost / animal / humanoid /
// construct) and by the share of its attack portion that arrives as
// projectile attacks, so source-specific taken modifiers (flat physical
// taken from projectile attacks / from animals, armour against
// projectiles, increased damage taken from ghosts) settle in the
// incoming-damage channel instead of staying inert.
//
// Classification is by monster name (the zone roster in core/data.mjs
// plus bosses). Projectile share abstraction: dedicated ranged
// monsters (hunters) throw/shoot with every attack (share 1); weapon
// humanoids split their attacks between melee and thrown/projectile
// (share .5); constructs occasionally shoot (share .25); animals and
// ghosts never make projectile attacks (share 0, their elemental
// portion is the spell channel already modelled in defense.mjs).
const GHOST = /亡魂|怨灵|幽灵|亡者|亡灵|浮灵|缚魂|界外之影|无名之王|永夜之王|Ghost|Wraith|Spirit/;
const ANIMAL = /蟹|狼|蛛|蝎|兽|鸟|蛇|猿|鬣狗|蠕行者|食腐者|潜行者|孢子行者|吞噬者|永冻之喉|腐根|织网者|海妖|Basilisk|Boulderback|Droolmaw|Plaguewing|Brood|Widow|Beast|Tunnelworm/;
const CONSTRUCT = /魔像|巨人|傀儡|圣像|构造体|群星之遗|守望者|Golem|Construct/;
const RANGED = /猎手|弓|弩|投掷|箭|Archer|Hunter/;

export function classifyEnemySource(name = '') {
  const kind = GHOST.test(name) ? 'ghost'
    : ANIMAL.test(name) ? 'animal'
    : CONSTRUCT.test(name) ? 'construct' : 'humanoid';
  const projectileShare = RANGED.test(name) ? 1
    : kind === 'humanoid' ? .5
    : kind === 'construct' ? .25 : 0;
  return {kind, projectileShare};
}

// Tags for a live enemy: spawn stamps them, older/test enemies fall
// back to classifying their name on the spot.
export function enemySource(e) {
  if (!e) return {kind: 'humanoid', projectileShare: .5};
  if (e.sourceKind) return {kind: e.sourceKind,
    projectileShare: e.sourceProjectileShare ?? 0};
  return classifyEnemySource(e.name || '');
}
