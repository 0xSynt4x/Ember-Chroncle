// Shared machinery for magic items that occupy a flask slot (flasks
// and tinctures roll/craft/name identically in the original: 1 prefix
// and/or 1 suffix, transmute/alteration/augment/scour/bauble), plus
// small generic helpers reused across the item modules. Keeping one
// copy here means a rule change lands in both systems at once instead
// of drifting between two near-identical implementations.

export const baseById = (bases, id) => bases.find(base => base.id === id);

// Weighted pick over [value, weight] entries; consumes exactly one
// rng() call. Falls back to the last entry on float residue.
export function pickWeighted(rng, entries) {
  let roll = rng() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [value, weight] of entries) {
    roll -= weight;
    if (roll < 0) return value;
  }
  return entries.at(-1)[0];
}

// Roll one affix from a pool. A definition may carry an `extra`
// second stat rolled right after the main value (tincture prefixes);
// flask definitions simply never set it.
export function rollMagicAffix(random, pool, excludeIds) {
  const options = pool.filter(def => !excludeIds.includes(def.id));
  const def = options[Math.floor(random() * options.length)];
  const affix = {id: def.id, name: def.name, stat: def.stat,
    value: def.min + random() * (def.max - def.min)};
  if (def.extra) affix.extra = {stat: def.extra.stat,
    value: def.extra.min + random() * (def.extra.max - def.extra.min)};
  return affix;
}

// Original: a magic flask/tincture gets 1 prefix and/or 1 suffix
// (1-2 mods), first side a coin flip, second side 70%.
export function rollMagicAffixes(random, prefixes, suffixes) {
  const affixes = [];
  const firstPrefix = random() < .5;
  affixes.push(rollMagicAffix(random, firstPrefix ? prefixes : suffixes, []));
  if (random() < .7)
    affixes.push(rollMagicAffix(random, firstPrefix ? suffixes : prefixes, []));
  return affixes;
}

// Drop rarity roll shared by flask/tincture generation: 45% magic.
export function rollMagicRarity(random, prefixes, suffixes) {
  const rarity = random() < .45 ? 'magic' : 'normal';
  return {rarity,
    affixes: rarity === 'magic' ? rollMagicAffixes(random, prefixes, suffixes) : []};
}

// Non-unique display name: prefix + base + ' · ' + suffix.
export function affixedName(affixes, baseName, prefixes, suffixes) {
  const pre = affixes.find(a => prefixes.some(def => def.id === a.id));
  const suf = affixes.find(a => suffixes.some(def => def.id === a.id));
  return (pre ? pre.name : '') + baseName + (suf ? ' · ' + suf.name : '');
}

export const MAGIC_CRAFT_CURRENCIES =
  ['transmute', 'alteration', 'augment', 'scour', 'bauble'];

// Currency crafting on a flask/tincture. Returns an error string or
// null on success. transmute normal->magic, alteration rerolls magic,
// augment adds the missing side, scour -> normal, bauble quality +1
// (cap 20). Uniques can only take quality (original: no scouring or
// transmuting a unique). `label` is 药剂 or 酊剂 for the messages;
// `nameOf` recomputes the display name after a successful craft.
export function craftMagicItem(item, currencyId, random,
    {label, prefixes, suffixes, nameOf}) {
  if (item.rarity === 'unique' && currencyId !== 'bauble')
    return `传奇${label}只能用玻璃弹珠提高品质。`;
  if (currencyId === 'transmute') {
    if (item.rarity !== 'normal') return `蜕变石只能用于普通${label}。`;
    item.rarity = 'magic';
    item.affixes = rollMagicAffixes(random, prefixes, suffixes);
  } else if (currencyId === 'alteration') {
    if (item.rarity !== 'magic') return `改造石只能用于魔法${label}。`;
    item.affixes = rollMagicAffixes(random, prefixes, suffixes);
  } else if (currencyId === 'augment') {
    if (item.rarity !== 'magic') return `增幅石只能用于魔法${label}。`;
    if (item.affixes.length >= 2) return `这瓶${label}已有两条词缀。`;
    const hasPrefix = item.affixes.some(a => prefixes.some(def => def.id === a.id));
    item.affixes.push(rollMagicAffix(random,
      hasPrefix ? suffixes : prefixes, item.affixes.map(a => a.id)));
  } else if (currencyId === 'scour') {
    if (item.rarity === 'normal') return `这瓶${label}已经是普通的了。`;
    item.rarity = 'normal'; item.affixes = [];
  } else if (currencyId === 'bauble') {
    if (item.quality >= 20) return `${label}品质已满。`;
    item.quality++;
  } else return `这种通货不能用于${label}。`;
  item.name = nameOf(item);
  return null;
}
