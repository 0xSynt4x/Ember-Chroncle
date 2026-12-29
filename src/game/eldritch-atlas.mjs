// Eldritch Atlas influence (PoE 3.19 shape), as pure functions.
//
// Red = The Searing Exarch (焚界者 side, ember currency), blue = The Eater
// of Worlds (灭界者 side, ichor currency). Only one influence can be active
// on the map device at a time; toggling the active one turns it off.
//
// Progress: killing the boss of a Tier 14+ map opened under an influence
// advances that influence's counter. The 14th such boss drops the sub-boss
// invitation (Black Star / Infinite Hunger), the 28th drops the pinnacle
// invitation (Searing Exarch / Eater of Worlds) and the counter resets, so
// the cycle repeats every 28 maps. The two counters are independent:
// switching influence never loses the other side's progress.
//
// Altars: an influenced map can spawn Eldritch Altars. Each altar offers
// exactly two choices, drawn from two distinct categories (player /
// eldritch minions / map boss); every choice pairs one upside with one
// downside and applies for the rest of the map. Upsides stack, a downside
// already taken cannot be taken again. This module models the choice and
// the aggregated numeric effects; how often altars spawn in a map and how
// the engine applies each stat key is the caller's job.
//
// Nothing here mutates its inputs or touches game state: every function
// returns fresh objects, and randomness is injected (a () => [0,1)
// function, or a numeric seed for a deterministic stream). Drop chances
// for the additional boss rewards are local approximations, not published
// GGG tables (same convention as src/data/currency-data.mjs). The quest
// chain that first unlocks each influence and the uber variants are not
// modelled; boss definitions carry the quest/regular area levels only.

const freeze = value => Object.freeze(value);

export const ELDRITCH_THRESHOLDS = freeze({
  minMapTier: 14,
  subBossAt: 14,
  pinnacleAt: 28,
});

export const ELDRITCH_INFLUENCES = freeze({
  exarch: freeze({
    id: 'exarch', color: 'red', nameZh: '焚界者', nameEn: 'The Searing Exarch',
    forceZh: '净化之火', forceEn: 'The Cleansing Fire', currencySide: 'ember',
    subBossId: 'black-star', pinnacleId: 'searing-exarch',
  }),
  eater: freeze({
    id: 'eater', color: 'blue', nameZh: '灭界者', nameEn: 'The Eater of Worlds',
    forceZh: '缠结', forceEn: 'The Tangle', currencySide: 'ichor',
    subBossId: 'infinite-hunger', pinnacleId: 'eater-of-worlds',
  }),
});

export const ELDRITCH_INVITATIONS = freeze({
  polaric: freeze({
    id: 'polaric', nameZh: '极地请柬', nameEn: 'Polaric Invitation',
    influence: 'exarch', bossId: 'black-star', dropsAt: ELDRITCH_THRESHOLDS.subBossAt,
  }),
  incandescent: freeze({
    id: 'incandescent', nameZh: '炽热请柬', nameEn: 'Incandescent Invitation',
    influence: 'exarch', bossId: 'searing-exarch', dropsAt: ELDRITCH_THRESHOLDS.pinnacleAt,
  }),
  writhing: freeze({
    id: 'writhing', nameZh: '蠕动请柬', nameEn: 'Writhing Invitation',
    influence: 'eater', bossId: 'infinite-hunger', dropsAt: ELDRITCH_THRESHOLDS.subBossAt,
  }),
  screaming: freeze({
    id: 'screaming', nameZh: '尖啸请柬', nameEn: 'Screaming Invitation',
    influence: 'eater', bossId: 'eater-of-worlds', dropsAt: ELDRITCH_THRESHOLDS.pinnacleAt,
  }),
});

const unique = (nameEn, nameZh, weight) => freeze({nameEn, nameZh, weight});
const extra = (id, nameZh, nameEn, chance) => freeze({id, nameZh, nameEn, chance});

// Guaranteed-unique pools are the regular (non-uber) 3.19 pools, so
// Dawnstrider (3.20, see src/data/version-exclusions.mjs) and the
// uber-only uniques are absent. Weights only rank rarity inside the pool.
export const ELDRITCH_BOSSES = freeze({
  'black-star': freeze({
    id: 'black-star', nameZh: '黑星', nameEn: 'The Black Star',
    influence: 'exarch', pinnacle: false, invitationId: 'polaric',
    arenaZh: '极地虚空', arenaEn: 'Polaric Void', questLevel: null, level: 82,
    rewards: freeze({
      guaranteedUnique: freeze([
        unique('Polaric Devastation', '极地毁灭', 60),
        unique('Sudden Dawn', '突然黎明', 40),
      ]),
      additional: freeze([
        extra('grand-ember', '宏伟异能余烬', 'Grand Eldritch Ember', .25),
        extra('eldritch-chaos', '异能混沌石', 'Eldritch Chaos Orb', .05),
      ]),
      voidstone: null,
    }),
  }),
  'searing-exarch': freeze({
    id: 'searing-exarch', nameZh: '灼热总督', nameEn: 'The Searing Exarch',
    influence: 'exarch', pinnacle: true, invitationId: 'incandescent',
    arenaZh: '耐心与智慧的缺席', arenaEn: 'Absence of Patience and Wisdom',
    questLevel: 83, level: 84,
    rewards: freeze({
      guaranteedUnique: freeze([
        unique('Dawnbreaker', '破晓者', 97),
        unique('Dissolution of the Flesh', '血肉分崩', 3),
      ]),
      additional: freeze([
        extra('exceptional-ember', '卓越异能余烬', 'Exceptional Eldritch Ember', .15),
        extra('eldritch-chaos', '异能混沌石', 'Eldritch Chaos Orb', .05),
        extra('eldritch-exalt', '异能崇高石', 'Eldritch Exalted Orb', .05),
        extra('eldritch-annul', '异能剥离石', 'Eldritch Orb of Annulment', .05),
        // Forbidden Flame is a jewel, not a currency; kind is set on roll.
        extra('forbidden-flame', '禁忌之焰', 'Forbidden Flame', .05),
      ]),
      voidstone: freeze({id: 'omniscient-voidstone', nameZh: '全知虚空石', nameEn: 'Omniscient Voidstone'}),
    }),
  }),
  'infinite-hunger': freeze({
    id: 'infinite-hunger', nameZh: '无尽饥饿', nameEn: 'The Infinite Hunger',
    influence: 'eater', pinnacle: false, invitationId: 'writhing',
    arenaZh: '沸腾食糜', arenaEn: 'Seething Chyme', questLevel: null, level: 82,
    rewards: freeze({
      guaranteedUnique: freeze([
        unique('Ceaseless Feast', '无尽盛宴', 60),
        unique('Black Zenith', '黑色天顶', 40),
      ]),
      additional: freeze([
        extra('grand-ichor', '宏伟异能灵液', 'Grand Eldritch Ichor', .25),
        extra('eldritch-chaos', '异能混沌石', 'Eldritch Chaos Orb', .05),
      ]),
      voidstone: null,
    }),
  }),
  'eater-of-worlds': freeze({
    id: 'eater-of-worlds', nameZh: '世界吞噬者', nameEn: 'The Eater of Worlds',
    influence: 'eater', pinnacle: true, invitationId: 'screaming',
    arenaZh: '对称与和谐的缺席', arenaEn: 'Absence of Symmetry and Harmony',
    questLevel: 83, level: 84,
    rewards: freeze({
      guaranteedUnique: freeze([
        unique('The Gluttonous Tide', '贪食之潮', 45),
        unique('Inextricable Fate', '无法逃脱的命运', 45),
        unique('Melding of the Flesh', '血肉融合', 10),
      ]),
      additional: freeze([
        extra('exceptional-ichor', '卓越异能灵液', 'Exceptional Eldritch Ichor', .15),
        extra('eldritch-chaos', '异能混沌石', 'Eldritch Chaos Orb', .05),
        extra('eldritch-exalt', '异能崇高石', 'Eldritch Exalted Orb', .05),
        extra('eldritch-annul', '异能剥离石', 'Eldritch Orb of Annulment', .05),
        extra('forbidden-flesh', '禁忌血肉', 'Forbidden Flesh', .05),
      ]),
      voidstone: freeze({id: 'grasping-voidstone', nameZh: '攫取虚空石', nameEn: 'Grasping Voidstone'}),
    }),
  }),
});

// --- altar modifier pools -------------------------------------------------
// Each mod rolls one value in [min, max] and writes it to `stat` (percent
// points unless the key says otherwise). `text` uses {v} for the roll.
const mod = (id, category, stat, min, max, text) =>
  freeze({id, category, stat, min, max, text});

const sharedUpsides = side => [
  mod('quantity-rarity', 'player', 'quantityPct', 10, 20,
    '此区域物品数量提高 {v}%，稀有度提高 {r}%'),
  mod(`${side}-currency-chance`, 'minions', 'eldritchCurrencyChancePct', 2, 4,
    `异能爪牙有 {v}% 几率额外掉落一枚${side === 'ember' ? '异能余烬' : '异能灵液'}`),
  mod('basic-currency-chance', 'minions', 'basicCurrencyChancePct', 3, 6,
    '异能爪牙有 {v}% 几率额外掉落一枚基础通货'),
  mod('divination-duplicate', 'player', 'divinationDuplicateChancePct', 15, 30,
    '被击杀敌人掉落的命运卡有 {v}% 几率复制一份'),
  mod('boss-quantity', 'boss', 'bossQuantityPct', 30, 60,
    '地图首领掉落物品数量提高 {v}%'),
];

export const ELDRITCH_ALTAR_MODS = freeze({
  exarch: freeze({
    upsides: freeze(sharedUpsides('ember')),
    downsides: freeze([
      mod('fire-chaos-penetration', 'player', 'monsterFireChaosPenetrationPct', 8, 15,
        '怪物火焰与混沌伤害穿透 {v}% 抗性'),
      mod('reduced-recovery', 'player', 'reducedRecoveryPct', 30, 60,
        '生命与能量护盾回复速度降低 {v}%'),
      mod('minion-extra-fire', 'minions', 'minionExtraFirePct', 40, 80,
        '异能爪牙获得相当于其物理伤害 {v}% 的额外火焰伤害'),
      mod('minion-ignite', 'minions', 'minionIgniteChancePct', 50, 100,
        '异能爪牙击中有 {v}% 几率点燃'),
      mod('boss-fire-chaos-resist', 'boss', 'bossFireChaosResistPct', 40, 80,
        '地图首领火焰与混沌抗性提高 {v}%'),
      mod('boss-extra-fire', 'boss', 'bossExtraFirePct', 50, 100,
        '地图首领获得相当于其物理伤害 {v}% 的额外火焰伤害'),
    ]),
  }),
  eater: freeze({
    upsides: freeze(sharedUpsides('ichor')),
    downsides: freeze([
      mod('cold-lightning-penetration', 'player', 'monsterColdLightningPenetrationPct', 8, 15,
        '怪物冰霜与闪电伤害穿透 {v}% 抗性'),
      mod('reduced-max-resist', 'player', 'reducedMaxResistPct', 3, 6,
        '玩家最大元素抗性降低 {v}%'),
      mod('minion-extra-cold', 'minions', 'minionExtraColdPct', 40, 80,
        '异能爪牙获得相当于其物理伤害 {v}% 的额外冰霜伤害'),
      mod('minion-chill-shock', 'minions', 'minionChillShockChancePct', 50, 100,
        '异能爪牙击中有 {v}% 几率冰缓或感电'),
      mod('boss-cold-lightning-resist', 'boss', 'bossColdLightningResistPct', 40, 80,
        '地图首领冰霜与闪电抗性提高 {v}%'),
      mod('boss-extra-cold', 'boss', 'bossExtraColdPct', 50, 100,
        '地图首领获得相当于其物理伤害 {v}% 的额外冰霜伤害'),
    ]),
  }),
});

export const ELDRITCH_ALTAR_CATEGORIES = freeze(['player', 'minions', 'boss']);

// --- helpers ---------------------------------------------------------------

const ALIASES = {
  exarch: 'exarch', red: 'exarch', ember: 'exarch', 'searing-exarch': 'exarch',
  eater: 'eater', blue: 'eater', ichor: 'eater', 'eater-of-worlds': 'eater',
};

// Canonical influence id, or null for "no influence". Throws on anything
// else so a typo cannot silently clear the player's influence.
export function resolveInfluence(input) {
  if (input == null || input === 'none' || input === 'off') return null;
  const resolved = ALIASES[input];
  if (!resolved) throw new TypeError(`未知异能影响: ${input}`);
  return resolved;
}

function bossDefinition(bossId) {
  const boss = ELDRITCH_BOSSES[bossId];
  if (!boss) throw new TypeError(`未知异能首领: ${bossId}`);
  return boss;
}

// Accepts a () => [0,1) function or a numeric seed (deterministic stream).
function rngFrom(source) {
  if (typeof source === 'function') {
    return () => {
      const value = source();
      if (!Number.isFinite(value)) throw new TypeError('随机函数必须返回有限数值');
      return Math.min(Math.max(value, 0), 1 - Number.EPSILON);
    };
  }
  if (Number.isFinite(source)) {
    let state = (Math.floor(source) >>> 0) || 1;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  throw new TypeError('需要随机函数或数值种子');
}

const count = value =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;

// --- state -----------------------------------------------------------------

export function createEldritchAtlas(overrides = {}) {
  return normalizeEldritchAtlas(overrides);
}

// Sanitizes arbitrary (e.g. save-loaded) data into a valid state. Progress
// is kept inside the current 28-map cycle; totals and invitation counts
// only ever grow, so negatives and fractions are clamped away.
export function normalizeEldritchAtlas(raw = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  let influence = null;
  try { influence = resolveInfluence(source.influence ?? null); } catch { influence = null; }
  const invitations = {};
  for (const id of Object.keys(ELDRITCH_INVITATIONS)) {
    invitations[id] = count(source.invitations?.[id]);
  }
  const defeated = {};
  for (const id of Object.keys(ELDRITCH_BOSSES)) {
    defeated[id] = source.defeated?.[id] === true;
  }
  return {
    influence,
    progress: {
      exarch: count(source.progress?.exarch) % ELDRITCH_THRESHOLDS.pinnacleAt,
      eater: count(source.progress?.eater) % ELDRITCH_THRESHOLDS.pinnacleAt,
    },
    totalMaps: {
      exarch: count(source.totalMaps?.exarch),
      eater: count(source.totalMaps?.eater),
    },
    invitations,
    defeated,
    voidstones: {
      'omniscient-voidstone': source.voidstones?.['omniscient-voidstone'] === true,
      'grasping-voidstone': source.voidstones?.['grasping-voidstone'] === true,
    },
  };
}

const clone = state => normalizeEldritchAtlas(structuredClone(state ?? {}));

// Selecting the other influence switches to it; selecting the active one
// (or null/'off') turns influence off. Progress is never touched.
export function toggleInfluence(state, input) {
  const next = clone(state);
  const target = resolveInfluence(input);
  next.influence = target === next.influence ? null : target;
  return next;
}

export function setInfluence(state, input) {
  const next = clone(state);
  next.influence = resolveInfluence(input);
  return next;
}

export function influenceProgress(state, input) {
  const clean = clone(state);
  const influence = resolveInfluence(input ?? clean.influence);
  if (!influence) return null;
  const current = clean.progress[influence];
  const {subBossAt, pinnacleAt} = ELDRITCH_THRESHOLDS;
  const nextAt = current < subBossAt ? subBossAt : pinnacleAt;
  const nextInvitation = Object.values(ELDRITCH_INVITATIONS)
    .find(invitation => invitation.influence === influence && invitation.dropsAt === nextAt);
  return {
    influence,
    current,
    subBossAt,
    pinnacleAt,
    nextAt,
    remaining: nextAt - current,
    nextInvitationId: nextInvitation.id,
    totalMaps: clean.totalMaps[influence],
  };
}

// Records one influenced map boss kill. `tier` is the map tier and
// `influence` the influence the map was opened under (defaults to the
// currently selected one, so toggling mid-map cannot rewrite the map).
// Returns {state, counted, reason, invitation, progress}; `invitation`
// is the dropped invitation definition or null.
export function recordMapBossKill(state, {tier, influence} = {}) {
  const next = clone(state);
  const active = resolveInfluence(influence ?? next.influence);
  const progressOf = () => (active ? influenceProgress(next, active) : null);
  if (!active) {
    return {state: next, counted: false, reason: 'no-influence', invitation: null, progress: null};
  }
  if (!Number.isInteger(tier) || tier < ELDRITCH_THRESHOLDS.minMapTier) {
    return {state: next, counted: false, reason: 'tier-too-low', invitation: null, progress: progressOf()};
  }
  next.progress[active] += 1;
  next.totalMaps[active] += 1;
  const reached = next.progress[active];
  const invitation = Object.values(ELDRITCH_INVITATIONS)
    .find(entry => entry.influence === active && entry.dropsAt === reached) ?? null;
  if (invitation) next.invitations[invitation.id] += 1;
  if (reached >= ELDRITCH_THRESHOLDS.pinnacleAt) next.progress[active] = 0;
  return {state: next, counted: true, reason: null, invitation, progress: progressOf()};
}

// --- altars ----------------------------------------------------------------

function rollMod(definition, rng) {
  const value = definition.min +
    Math.floor(rng() * (definition.max - definition.min + 1));
  const rolled = {
    id: definition.id,
    category: definition.category,
    stats: {[definition.stat]: value},
  };
  // The quantity upside also carries rarity, rolled above quantity.
  if (definition.id === 'quantity-rarity') {
    rolled.stats.rarityPct = value + 5 + Math.floor(rng() * 11);
  }
  rolled.text = definition.text
    .replace('{v}', value)
    .replace('{r}', rolled.stats.rarityPct ?? value);
  return rolled;
}

// Rolls one altar: two choices from two distinct categories, each pairing
// an upside with a downside of the same category. Downsides listed in
// `activeDownsideIds` (already taken this map) are excluded, mirroring
// the original no-stacking rule; if a category runs out of downsides the
// altar falls back to the remaining categories.
export function rollAltar(influenceOrState, rngSource, {activeDownsideIds = []} = {}) {
  const influence = resolveInfluence(
    typeof influenceOrState === 'string' || influenceOrState == null
      ? influenceOrState
      : influenceOrState.influence);
  if (!influence) throw new TypeError('没有激活的异能影响，无法生成祭坛');
  const rng = rngFrom(rngSource);
  const pool = ELDRITCH_ALTAR_MODS[influence];
  const taken = new Set(activeDownsideIds);
  const categories = ELDRITCH_ALTAR_CATEGORIES.filter(category =>
    pool.upsides.some(entry => entry.category === category) &&
    pool.downsides.some(entry => entry.category === category && !taken.has(entry.id)));
  if (categories.length < 2) {
    throw new RangeError('可用祭坛类别不足两个（负面效果已全部取得）');
  }
  const shuffled = [...categories];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const pick = entries => entries[Math.floor(rng() * entries.length)];
  const choices = shuffled.slice(0, 2).map((category, index) => ({
    index,
    category,
    upside: rollMod(pick(pool.upsides.filter(entry => entry.category === category)), rng),
    downside: rollMod(
      pick(pool.downsides.filter(entry => entry.category === category && !taken.has(entry.id))),
      rng),
  }));
  return {influence, choices};
}

// Per-map altar accumulation. `choices` holds the taken choice objects in
// order; effects are derived, never stored, so they cannot drift.
export function createAltarRun(influenceOrState) {
  const influence = resolveInfluence(
    typeof influenceOrState === 'string' || influenceOrState == null
      ? influenceOrState
      : influenceOrState.influence);
  if (!influence) throw new TypeError('没有激活的异能影响，无法开启祭坛地图');
  return {influence, choices: []};
}

export function altarEffects(runOrChoices) {
  const choices = Array.isArray(runOrChoices) ? runOrChoices : runOrChoices?.choices ?? [];
  const effects = {};
  for (const choice of choices) {
    for (const side of [choice.upside, choice.downside]) {
      for (const [stat, value] of Object.entries(side?.stats ?? {})) {
        if (Number.isFinite(value)) effects[stat] = (effects[stat] ?? 0) + value;
      }
    }
  }
  return effects;
}

// Applies one of an altar's two choices (by index 0/1 or the choice
// object itself) to the run. Rejects, leaving the run unchanged, when the
// altar belongs to the other influence or its downside is already active.
export function chooseAltar(run, altar, choice) {
  const unchanged = reason => ({ok: false, reason, run: structuredClone(run), effects: altarEffects(run)});
  if (!run || !altar || altar.influence !== run.influence) {
    return unchanged('influence-mismatch');
  }
  const picked = typeof choice === 'number'
    ? altar.choices?.[choice]
    : altar.choices?.find(entry =>
        entry.upside.id === choice?.upside?.id &&
        entry.downside.id === choice?.downside?.id);
  if (!picked) return unchanged('invalid-choice');
  if (run.choices.some(taken => taken.downside.id === picked.downside.id)) {
    return unchanged('downside-already-active');
  }
  const next = structuredClone(run);
  next.choices.push(structuredClone(picked));
  return {ok: true, reason: null, run: next, effects: altarEffects(next)};
}

// --- boss entry and rewards ------------------------------------------------

export function canEnterBoss(state, bossId) {
  const boss = bossDefinition(bossId);
  return clone(state).invitations[boss.invitationId] > 0;
}

// Spends one invitation to open the boss arena.
export function consumeInvitation(state, bossId) {
  const boss = bossDefinition(bossId);
  const next = clone(state);
  if (next.invitations[boss.invitationId] < 1) {
    return {ok: false, reason: 'missing-invitation', state: next, boss};
  }
  next.invitations[boss.invitationId] -= 1;
  return {ok: true, reason: null, state: next, boss};
}

// Rolls one kill's rewards: exactly one guaranteed unique from the pool,
// each additional drop independently (scaled by map item quantity, capped
// at certainty), plus the voidstone on a pinnacle first kill.
export function rollBossRewards(bossId, rngSource, {firstKill = false, quantityPct = 0} = {}) {
  const boss = bossDefinition(bossId);
  const rng = rngFrom(rngSource);
  const rewards = [];
  const pool = boss.rewards.guaranteedUnique;
  const totalWeight = pool.reduce((sum, entry) => sum + entry.weight, 0);
  let roll = rng() * totalWeight;
  const uniqueDrop = pool.find(entry => (roll -= entry.weight) < 0) ?? pool[pool.length - 1];
  rewards.push({
    kind: 'unique', id: uniqueDrop.nameEn, nameZh: uniqueDrop.nameZh,
    nameEn: uniqueDrop.nameEn, count: 1, guaranteed: true,
  });
  const quantityScale = 1 + Math.max(0, Number.isFinite(quantityPct) ? quantityPct : 0) / 100;
  for (const entry of boss.rewards.additional) {
    if (rng() < Math.min(1, entry.chance * quantityScale)) {
      rewards.push({
        kind: entry.id.startsWith('forbidden-') ? 'jewel' : 'currency',
        id: entry.id, nameZh: entry.nameZh, nameEn: entry.nameEn,
        count: 1, guaranteed: false,
      });
    }
  }
  if (firstKill && boss.rewards.voidstone) {
    rewards.push({
      kind: 'voidstone', id: boss.rewards.voidstone.id,
      nameZh: boss.rewards.voidstone.nameZh, nameEn: boss.rewards.voidstone.nameEn,
      count: 1, guaranteed: true,
    });
  }
  return rewards;
}

// Records a boss kill: marks it defeated, grants the voidstone on the
// first pinnacle kill, and returns the rolled rewards. Consuming the
// invitation is separate (consumeInvitation) so a failed attempt that
// never kills the boss does not need its state rewound here.
export function recordBossKill(state, bossId, rngSource, options = {}) {
  const boss = bossDefinition(bossId);
  const next = clone(state);
  const firstKill = !next.defeated[bossId];
  next.defeated[bossId] = true;
  const voidstone = firstKill && boss.rewards.voidstone ? boss.rewards.voidstone : null;
  if (voidstone) next.voidstones[voidstone.id] = true;
  const rewards = rollBossRewards(bossId, rngSource, {...options, firstKill});
  return {state: next, boss, firstKill, voidstone, rewards};
}
