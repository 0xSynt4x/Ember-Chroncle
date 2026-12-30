// PoB CalcDefence.lua uses the same hit damage for each type of recoup.
const DURATION = 4;
const STEP = .25;
const TICKS = DURATION / STEP;

export function lifeRecoveryLimit(state, stats) {
  if (!stats.petrifiedLifeCap || stats.chaosImmune) return stats.maxHp;
  // A flask can already have raised life above half. Other sources preserve that excess.
  return Math.min(stats.maxHp, Math.max(state.playerHp, stats.fullLife / 2));
}

export function newRecoup() {
  return [];
}

export function addRecoup(s, stats, damageTaken) {
  if (!(damageTaken > 0) || s.playerHp <= 0) return;
  // Nine Lives: recoup effects instead occur over 3 seconds (same
  // total, faster rate).
  const duration = stats.recoupDurationSeconds > 0
    ? stats.recoupDurationSeconds : DURATION;
  const ticks = Math.round(duration / STEP);
  const perSecond = damageTaken / duration;
  // Vaal Pact (3.19) only disables Life Regeneration; recoup still recovers.
  const life = perSecond * Math.max(0, stats.lifeRecoup ?? 0);
  const mana = perSecond * Math.max(0, stats.manaRecoup ?? 0);
  const es = perSecond * Math.max(0, stats.esRecoup ?? 0);
  if (!life && !mana && !es) return;

  // Hits on the same tick expire together, even if their source stats differ.
  const last = s.recoup.at(-1);
  if (last?.ticks === ticks) {
    last.life += life;
    last.mana += mana;
    last.es += es;
  } else {
    s.recoup.push({ticks, life, mana, es});
    s.recoup.sort((a, b) => a.ticks - b.ticks);
  }
}

export function recoupRates(s, stats) {
  const rates = {life:0, mana:0, es:0};
  for (const entry of s.recoup) {
    rates.life += entry.life;
    rates.mana += entry.mana;
    rates.es += entry.es;
  }
  rates.life *= stats?.lifeRecoveryMod ?? 1;
  rates.mana *= stats?.manaRecoveryMod ?? 1;
  rates.es *= stats?.esRecoveryMod ?? 1;
  return rates;
}

export function tickRecoup(s, stats, dt = STEP) {
  if (!s.recoup.length || s.playerHp <= 0) return;
  const ticks = dt / STEP;
  if (!Number.isInteger(ticks) || ticks < 0) throw Error('承伤补偿需要按战斗时钟结算。');
  // A full pool loses this tick's recovery, but the other ticks still run.
  for (let i = 0; i < ticks && s.recoup.length; i++) {
    const rates = recoupRates(s, stats);
    s.playerHp = Math.min(lifeRecoveryLimit(s, stats), s.playerHp + rates.life * STEP);
    s.mana = Math.min(stats.manaCap, s.mana + rates.mana * STEP);
    s.barrier = Math.min(stats.barrierMax, s.barrier + rates.es * STEP);
    for (const entry of s.recoup) entry.ticks--;
    // Clear every expired entry: shifting only the head would leave
    // a same-tick expiry at ticks<=0 forever (permanent recoup).
    while (s.recoup.length && s.recoup[0].ticks <= 0) s.recoup.shift();
  }
}

export function validateRecoup(s) {
  const entries = s.recoup;
  if (!Array.isArray(entries) || entries.length > TICKS ||
      (entries.length && (s.recovery > 0 || s.playerHp <= 0))) {
    throw Error('承伤补偿记录无效。');
  }
  let previous = 0;
  for (const entry of entries) {
    if (!Number.isInteger(entry?.ticks) || entry.ticks <= previous || entry.ticks > TICKS ||
        Object.keys(entry).length !== 4 || !(entry.life || entry.mana || entry.es) ||
        [entry.life, entry.mana, entry.es].some(value => !Number.isFinite(value) || value < 0 || value > 1e12)) {
      throw Error('承伤补偿时间或回复量无效。');
    }
    previous = entry.ticks;
  }
}
