// Original ascendancy subsystems: gale force/tailwind, barkskin, fanatic
// charges, unbound avatar, shrine buffs, banner/valour, hallowing flame,
// sentinel of radiance, mirage archers, tinctures, master distiller.
// Numbers follow the PoB node text; state lives on s.ascSys.
export function newAscSys() {
  return {gale: 0, bark: 0, barkTimer: 0, fanatic: 0, fanaticUntil: 0,
    unboundFury: 0, unboundUntil: 0, shrine: null, shrineUntil: 0, shrineTimer: 0,
    valour: 0, bannerValour: 0, bannerUntil: 0, hallow: 0, hallowBuffUntil: 0,
    mirageUntil: 0, sentinelHp: 0, distillerUntil: 0, tinctureUntil: 0, tinctureBurn: 0};
}
const SHRINES = [
  {id: 'massive', name: '巨大神龛', stats: {hpPct: .4}},
  {id: 'brutal', name: '残暴神龛', stats: {damagePct: .3}},
  {id: 'echoing', name: '回响神龛', stats: {attackSpeed: .3, castSpeed: .3}},
  {id: 'resonating', name: '共鸣神龛', stats: {areaOfEffectPct: .5}},
  {id: 'replenishing', name: '补充神龛', stats: {lifeRegenPct: .04, manaRegenPctOfMax: .04}},
  {id: 'resistance', name: '抗性神龛', stats: {resistance: .25}},
  {id: 'diamond', name: '钻石神龛', stats: {critChance: .3}},
  {id: 'impenetrable', name: '坚不可摧神龛', stats: {lessDamageTaken: .3}},
];
export function ascSystemStats(s, flags) {
  const a = s.ascSys || newAscSys();
  const out = {};
  const now = s.elapsed;
  if (flags.tailwind || flags.galeForce) {
    const eff = 1 + (flags.tailwindPerGale || 0) * a.gale;
    out.attackSpeed = .08 * eff; out.movementSpeed = .08 * eff; out.evasion = .03 * eff;
    if (flags.galeLessPerStack) out.lessDamageTaken = Math.min(.4, flags.galeLessPerStack * a.gale);
  }
  if (flags.barkskin) out.suppressedDamagePrevented = (flags.barkSuppressPerMissing || 0) * Math.max(0, 10 - a.bark);
  if (flags.fanaticism && a.fanaticUntil > now) { out.castSpeed = .75; out.moreDamagePct = .25; }
  if (flags.unboundAvatar && a.unboundUntil > now) {
    out.moreDamagePct = (out.moreDamagePct || 0) + (flags.unboundMoreElemental || 0);
    if (flags.unboundAilments) { out.freezeChance = 1; out.shockChance = 1; out.igniteChance = 1; }
  }
  if (flags.shrine && a.shrine && a.shrineUntil > now) {
    const scale = 1 + (flags.shrineEffectPct || 0);
    for (const [k, v] of Object.entries(a.shrine.stats)) out[k] = (out[k] || 0) + v * scale;
  }
  if (flags.banner && a.bannerUntil > now) out.lifeRegenPct = .001 * a.bannerValour;
  if (flags.hallowingFlame && a.hallowBuffUntil > now) out.moreDamagePct = (out.moreDamagePct || 0) + .1 * Math.min(8, a.hallow);
  if (flags.mirageLimit && a.mirageUntil > now) out.moreDamagePct = (out.moreDamagePct || 0) + .5 * (1 + (flags.mirageLimit || 0));
  if (flags.tinctureLimit && a.tinctureUntil > now) out.damagePct = (out.damagePct || 0) + .25;
  if (a.distillerUntil > now) {
    if (flags.distillerCritPct) out.critChancePct = flags.distillerCritPct;
    if (flags.distillerPenetration) out.elementalPenetration = flags.distillerPenetration;
  }
  return out;
}
export function tickAscSystems(s, stats, dt, random) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys, now = s.elapsed;
  if (stats.barkskin) {
    a.barkTimer += dt;
    while (a.barkTimer >= .5) { a.barkTimer -= .5; a.bark = Math.min(10, a.bark + 1); }
  }
  if (stats.shrine) {
    a.shrineTimer += dt;
    if (a.shrineTimer >= 10) {
      a.shrineTimer = 0;
      a.shrine = SHRINES[Math.floor(random(s) * SHRINES.length)];
      a.shrineUntil = now + 10;
    }
  }
  if (stats.fanaticism && s.recent?.hitEnemy && now - s.recent.hitEnemy < 1) {
    a.fanaticTimer = (a.fanaticTimer || 0) + dt;
    if (a.fanaticTimer >= 1) {
      a.fanaticTimer = 0;
      a.fanatic += 1;
      if (a.fanatic >= 4 + (stats.fanaticMax || 0)) { a.fanatic = 0; a.fanaticUntil = now + 5; }
    }
  }
  if (stats.banner) {
    a.valour = Math.min(100, a.valour + dt * 2);
    if (a.bannerUntil <= now && a.valour >= 50) {
      a.bannerValour = a.valour; a.valour = 0;
      a.bannerUntil = now + 10 * (1 + (stats.bannerDurationPct || 0));
    }
  }
  if (stats.tinctureLimit) {
    if (a.tinctureUntil <= now && (s.mana || 0) > 0) { a.tinctureUntil = now + 8; a.tinctureBurn = 0; }
    if (a.tinctureUntil > now) {
      a.tinctureBurn += dt * (1 - (stats.tinctureManaBurnLess || 0));
      s.mana = Math.max(0, (s.mana || 0) - a.tinctureBurn * dt * 2);
      if (s.mana <= 0) a.tinctureUntil = now + (stats.tinctureLinger ? 3 : 0);
    }
  }
  if (stats.sentinel && a.sentinelHp <= 0) a.sentinelHp = 500 + s.level * 50;
}
export function ascOnSkillUse(s, stats) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  if (stats.galeForce) a.gale = Math.min(10, a.gale + 1);
  if (stats.mirageLimit) a.mirageUntil = s.elapsed + 8 * (1 + (stats.mirageDurationPct || 0));
  if (stats.flaskDistiller) {
    let consumed = false;
    for (const slot of s.flasks || []) {
      if (slot.flask && slot.charges >= 3) { slot.charges -= 3; consumed = true; }
    }
    if (consumed) a.distillerUntil = s.elapsed + 4;
  }
}
export function ascOnHit(s, stats, enemy) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  if (stats.hallowingFlame && enemy) {
    a.hallow = Math.min(1 + (stats.hallowingLimit || 0), a.hallow + 1);
    a.hallowBuffUntil = s.elapsed + 4;
  }
  if (stats.unboundAvatar && a.unboundUntil <= s.elapsed) {
    a.unboundFury += 1;
    if (a.unboundFury >= 50) { a.unboundFury = 0; a.unboundUntil = s.elapsed + 10; }
  }
}
export function ascOnPlayerHit(s, stats, spell) {
  s.ascSys ??= newAscSys();
  const a = s.ascSys;
  if (stats.galeForce) a.gale = 0;
  if (stats.barkskin && spell) a.bark = Math.max(0, a.bark - 1);
}
