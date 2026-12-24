// Optional, standalone ailment rules. The combat engine opts in by importing
// this module; defaults are inert so existing combat and saves stay unchanged.
export const AILMENT_RULES = Object.freeze({
  puncture: Object.freeze({ chance: 0, strength: 0.10, duration: 8, hits: 5, maxStacks: 5, bossStacks: 5, effect: 'impale' }),
  armorBreak: Object.freeze({ chance: 0, strength: 0.08, duration: 5, maxStacks: 5, bossStacks: 3, effect: 'armorReduction' }),
  burn: Object.freeze({ chance: 0, strength: 0.10, duration: 4, maxStacks: 1, bossStacks: 1, effect: 'fireDot' }),
  brittle: Object.freeze({ chance: 0, strength: 0.05, duration: 4, maxStacks: 5, bossStacks: 3, effect: 'damageTaken' }),
  weaken: Object.freeze({ chance: 0, strength: 0.05, duration: 4, maxStacks: 5, bossStacks: 3, effect: 'damageDealt' }),
  wither: Object.freeze({ chance: 0, strength: 0.05, duration: 5, maxStacks: 5, bossStacks: 3, effect: 'chaosDamageTaken' }),
});

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const isRecord = v => !!v && typeof v === 'object' && !Array.isArray(v);

// Config shape: { puncture: {enabled, chance, strength, duration, maxStacks}, ... }.
// Missing entries and disabled entries remain inert.
export function createAilmentModel(options = {}) {
  if (!isRecord(options)) throw new TypeError('异常配置必须是对象。');
  const model = {};
  for (const [kind, rule] of Object.entries(AILMENT_RULES)) {
    const input = options[kind] ?? {};
    if (!isRecord(input)) throw new TypeError(`异常配置 ${kind} 无效。`);
    model[kind] = Object.freeze({
      enabled: input.enabled === true,
      chance: clamp(Number.isFinite(input.chance) ? input.chance : rule.chance, 0, 1),
      strength: clamp(Number.isFinite(input.strength) ? input.strength : rule.strength, 0, 1),
      duration: clamp(Number.isFinite(input.duration) ? input.duration : rule.duration, 0, 20),
      maxStacks: Math.floor(clamp(Number.isFinite(input.maxStacks) ? input.maxStacks : rule.maxStacks, 1, 20)),
      bossStacks: Math.floor(clamp(Number.isFinite(input.bossStacks) ? input.bossStacks : rule.bossStacks, 1, 20)),
    });
  }
  return Object.freeze(model);
}

// A successful proc adds one stack, refreshing its duration. Reaching the cap
// never increases strength beyond cap × strength; bosses use their lower cap.
export function applyAilment(target, kind, model, { random = Math.random, boss = false, chance, strength, duration, stacks = 1 } = {}) {
  if (!isRecord(target) || !isRecord(model) || !AILMENT_RULES[kind]) throw new TypeError('异常目标、模型或种类无效。');
  const rule = model[kind];
  if (!rule?.enabled) return false;
  const procChance = clamp(Number.isFinite(chance) ? chance : rule.chance, 0, 1);
  if (random() >= procChance) return false;
  const cap = boss ? Math.min(rule.maxStacks, rule.bossStacks) : rule.maxStacks;
  const add = Math.max(1, Math.floor(Number.isFinite(stacks) ? stacks : 1));
  const current = (Array.isArray(target.ailments) ? target.ailments : []).find(a => a.kind === kind);
  if (!Array.isArray(target.ailments)) target.ailments = [];
  const entry = current || { kind, stacks: 0, strength: 0, remaining: 0 };
  entry.stacks = Math.min(cap, entry.stacks + add);
  entry.strength = clamp(Number.isFinite(strength) ? strength : rule.strength, 0, 1);
  entry.remaining = clamp(Number.isFinite(duration) ? duration : rule.duration, 0, 20);
  if (!current) target.ailments.push(entry);
  return true;
}

export function advanceAilments(target, seconds) {
  if (!isRecord(target) || !Array.isArray(target.ailments) || !Number.isFinite(seconds) || seconds < 0) throw new TypeError('异常推进参数无效。');
  target.ailments = target.ailments.filter(a => (a.remaining -= seconds) > 0);
  return target.ailments;
}

// Propagation is explicit and shallow: each source stack is offered once to
// each target; it cannot recursively fan out without another call.
export function propagateAilments(source, targets, model, { bossTargets = new Set(), random = Math.random } = {}) {
  if (!isRecord(source) || !Array.isArray(targets)) throw new TypeError('异常传播参数无效。');
  let applied = 0;
  for (const a of source.ailments || []) {
    for (const target of targets) {
      if (target === source) continue;
      if (applyAilment(target, a.kind, model, { random, boss: bossTargets.has(target), chance: 1, strength: a.strength, duration: a.remaining, stacks: a.stacks })) applied++;
    }
  }
  return applied;
}

// Save-field validator intended for callers that choose to persist this optional
// model. Legacy saves can omit `ailments`; malformed entries are rejected.
export function validateAilments(value) {
  if (value === undefined) return true;
  if (!Array.isArray(value) || value.length > Object.keys(AILMENT_RULES).length) return false;
  const seen = new Set();
  return value.every(a => isRecord(a) && AILMENT_RULES[a.kind] && !seen.has(a.kind) && seen.add(a.kind) &&
    Number.isInteger(a.stacks) && a.stacks >= 1 && a.stacks <= 20 &&
    Number.isFinite(a.strength) && a.strength >= 0 && a.strength <= 1 &&
    Number.isFinite(a.remaining) && a.remaining > 0 && a.remaining <= 20);
}
