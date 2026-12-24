// node tools/import-minion-gems.mjs [--check]
import assert from 'node:assert/strict';
import {readdir, readFile, writeFile} from 'node:fs/promises';

const root = new URL('../PathOfBuilding-dev/src/Data/', import.meta.url);
const output = new URL('../src/data/minion-gem-data.mjs', import.meta.url);

// This list is the stable runtime identity and the explicit idle-side event
// mapping. PoB numeric data and descriptions are imported below from source.
const definitions = [
  ['summon-zombie', 'RaiseZombie', 'raise-zombie', 'base', '召唤僵尸', 'zombie', 'spawn', 'cast', 'targeted', ['corpse'], ['自动选取并消耗一具尸体，放置僵尸']],
  ['summon-zombie-slamming', 'RaiseZombieAltX', 'raise-zombie', 'slamming', '召唤僵尸之猛击', 'zombie', 'spawn', 'cast', 'targeted', ['corpse'], ['自动选取并消耗一具尸体，放置僵尸']],
  ['summon-zombie-falling', 'RaiseZombieAltY', 'raise-zombie', 'falling', '召唤僵尸之坠落', 'zombie', 'spawn', 'cast', 'targeted', [], ['自动放置坠落僵尸', '执行落地范围攻击']],
  ['raise-spectre', 'RaiseSpectre', 'raise-spectre', 'base', '召唤幽魂', 'spectre', 'spawn', 'cast', 'corpse-target', ['corpse', 'selected-monster'], ['自动选取尸体并记录其怪物类型', '使用所选怪物的幽魂数据']],
  ['raise-spectre-transience', 'RaiseSpectreAltX', 'raise-spectre', 'transience', '召唤幽魂之无常', 'spectre', 'spawn', 'cast', 'corpse-target', ['corpse', 'selected-monster'], ['自动选取尸体并记录其怪物类型', '按技能设定的持续时间让幽魂消失']],
  ['summon-skeletons', 'SummonSkeletons', 'summon-skeletons', 'base', '召唤骷髅', 'skeleton', 'spawn', 'cast', 'targeted', [], ['自动放置骷髅', '按持续时间移除骷髅']],
  ['summon-skeletons-archers', 'SummonSkeletonsAltX', 'summon-skeletons', 'archers', '召唤骷髅之弓手', 'skeleton-archer', 'spawn', 'cast', 'targeted', [], ['自动放置骷髅弓手', '按持续时间移除骷髅']],
  ['summon-skeletons-mages', 'SummonSkeletonsAltY', 'summon-skeletons', 'mages', '召唤骷髅之法师', 'skeleton-mage', 'spawn', 'cast', 'targeted', [], ['自动放置随机元素骷髅法师', '按持续时间移除骷髅']],
  ['vaal-summon-skeletons', 'VaalSummonSkeletons', 'summon-skeletons', 'vaal', '瓦尔·召唤骷髅', 'skeleton', 'spawn', 'vaal-cast', 'targeted', ['souls'], ['模拟瓦尔灵魂消耗与防止重复使用时间', '自动放置骷髅军团']],
  ['dominating-blow', 'DominatingBlow', 'dominating-blow', 'base', '霸气之击', 'sentinel-of-dominance', 'spawn', 'debuffed-enemy-kill', 'enemy-target', ['hit', 'debuffed-enemy-kill'], ['模拟命中并给敌人施加减益', '敌人在减益期间死亡时消耗尸体并召唤哨兵']],
  ['dominating-blow-inspiring', 'DominatingBlowAltX', 'dominating-blow', 'inspiring', '霸气之击之激励', 'sentinel-of-dominance', 'spawn', 'debuffed-enemy-kill', 'enemy-target', ['hit', 'debuffed-enemy-kill'], ['模拟命中并给敌人施加减益', '敌人在减益期间死亡时消耗尸体并召唤哨兵']],
  ['vaal-domination', 'VaalDomination', 'dominating-blow', 'vaal', '瓦尔·支配', 'sentinel-of-dominance', 'upgrade', 'vaal-cast', 'existing-minion', ['souls', 'existing-minion'], ['检查可升级的霸气哨兵', '升级现有哨兵并替换其持续时间']],
  ['animate-guardian', 'AnimateGuardian', 'animate-guardian', 'base', '幻化守卫', 'animated-guardian', 'spawn', 'cast', 'item-target', ['equipment-item'], ['从守卫装备配置提供可幻化物品', '将装备数据应用到同一个守卫']],
  ['animate-guardian-smiting', 'AnimateGuardianAltX', 'animate-guardian', 'smiting', '幻化守卫之惩击', 'animated-guardian', 'spawn', 'cast', 'item-target', ['equipment-item'], ['从守卫装备配置提供可幻化物品', '将装备数据应用到同一个守卫']],
  ['animate-weapon', 'AnimateWeapon', 'animate-weapon', 'base', '幻化武器', 'animated-weapon', 'spawn', 'cast', 'weapon-target', ['weapon-item-or-lingering-blade'], ['自动提供可幻化武器或持续刀锋代理', '按持续时间移除武器']],
  ['animate-weapon-self-reflection', 'AnimateWeaponAltX', 'animate-weapon', 'self-reflection', '幻化武器之自我映照', 'animated-weapon', 'spawn', 'cast', 'main-hand-weapon', ['main-hand-weapon'], ['从主手武器生成复制武器代理', '按持续时间移除武器']],
  ['animate-weapon-ranged-arms', 'AnimateWeaponAltY', 'animate-weapon', 'ranged-arms', '幻化武器之远程武器', 'animated-weapon', 'spawn', 'cast', 'weapon-target', ['ranged-weapon-item-or-lingering-blade'], ['自动提供可幻化远程武器或持续刀锋代理', '按持续时间移除武器']],
  ['vaal-animate-weapon', 'VaalAnimateWeapon', 'animate-weapon', 'vaal', '瓦尔·幻化武器', 'animated-weapon', 'spawn', 'vaal-cast', 'weapon-target', ['souls', 'weapon-items-or-lingering-blades'], ['模拟瓦尔灵魂消耗与防止重复使用时间', '自动提供多把武器或持续刀锋代理']],
  ['summon-raging-spirit', 'SummonRagingSpirit', 'summon-raging-spirit', 'base', '召唤愤怒狂灵', 'raging-spirit', 'spawn', 'cast', 'targeted', [], ['自动放置狂灵', '按持续时间移除狂灵']],
  ['summon-raging-spirit-enormity', 'SummonRagingSpiritAltX', 'summon-raging-spirit', 'enormity', '召唤愤怒狂灵之巨大', 'raging-spirit', 'spawn', 'cast', 'targeted', [], ['自动放置狂灵', '按持续时间移除狂灵']],
  ['herald-of-agony', 'HeraldOfAgony', 'herald-of-agony', 'base', '苦痛之捷', 'agony-crawler', 'spawn', 'reservation-and-virulence', 'automatic', ['reservation', 'virulence'], ['模拟保留', '根据毒性层数维持毒性魔像并映射其伤害状态']],
  ['herald-of-purity', 'HeraldOfPurity', 'herald-of-purity', 'base', '纯净之捷', 'sentinel-of-purity', 'spawn', 'reservation-and-eligible-kill', 'automatic', ['reservation', 'eligible-kill'], ['模拟保留', '在来源描述规定的击杀条件下召唤哨兵']],
  ['blink-arrow', 'BlinkArrow', 'blink-arrow', 'base', '闪现射击', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置分身', '处理技能位移与冷却']],
  ['blink-arrow-bombarding-clones', 'BlinkArrowAltX', 'blink-arrow', 'bombarding-clones', '闪现射击之轰炸分身', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置轰炸分身', '处理技能位移与冷却']],
  ['blink-arrow-prismatic-clones', 'BlinkArrowAltY', 'blink-arrow', 'prismatic-clones', '闪现射击之棱彩分身', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置棱彩分身', '处理技能位移与冷却']],
  ['mirror-arrow', 'MirrorArrow', 'mirror-arrow', 'base', '魅影射击', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置分身', '处理技能位移与冷却']],
  ['mirror-arrow-bombarding-clones', 'MirrorArrowAltX', 'mirror-arrow', 'bombarding-clones', '魅影射击之轰炸分身', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置轰炸分身', '处理技能位移与冷却']],
  ['mirror-arrow-prismatic-clones', 'MirrorArrowAltY', 'mirror-arrow', 'prismatic-clones', '魅影射击之棱彩分身', 'bow-clone', 'spawn', 'cast', 'travel-target', ['bow', 'cooldown'], ['自动使用弓技能并放置棱彩分身', '处理技能位移与冷却']],
  ['summon-chaos-golem', 'SummonChaosGolem', 'summon-chaos-golem', 'base', '召唤混沌魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-chaos-golem-hordes', 'SummonChaosGolemAltX', 'summon-chaos-golem', 'hordes', '召唤混沌魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-chaos-golem-maelstrom', 'SummonChaosGolemAltY', 'summon-chaos-golem', 'maelstrom', '召唤混沌魔像之涡流', 'golem', 'spawn', 'cast-and-resummon', 'automatic', ['cooldown'], ['自动召唤并在死亡后重新召唤魔像', '处理技能冷却']],
  ['summon-ice-golem', 'SummonIceGolem', 'summon-ice-golem', 'base', '召唤寒冰魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-ice-golem-hordes', 'SummonIceGolemAltX', 'summon-ice-golem', 'hordes', '召唤寒冰魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-ice-golem-shattering', 'SummonIceGolemAltY', 'summon-ice-golem', 'shattering', '召唤寒冰魔像之碎裂', 'golem', 'spawn', 'cast-and-resummon', 'automatic', ['cooldown'], ['自动召唤并在死亡后重新召唤魔像', '处理技能冷却']],
  ['summon-flame-golem', 'SummonFlameGolem', 'summon-flame-golem', 'base', '召唤烈焰魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-flame-golem-hordes', 'SummonFlameGolemAltX', 'summon-flame-golem', 'hordes', '召唤烈焰魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-flame-golem-meteor', 'SummonFlameGolemAltY', 'summon-flame-golem', 'meteor', '召唤烈焰魔像之陨石', 'golem', 'spawn', 'cast-and-resummon', 'automatic', ['cooldown'], ['自动召唤并在死亡后重新召唤魔像', '处理技能冷却']],
  ['summon-lightning-golem', 'SummonLightningGolem', 'summon-lightning-golem', 'base', '召唤闪电魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-lightning-golem-hordes', 'SummonLightningGolemAltX', 'summon-lightning-golem', 'hordes', '召唤闪电魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-stone-golem', 'SummonStoneGolem', 'summon-stone-golem', 'base', '召唤巨石魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-stone-golem-hordes', 'SummonStoneGolemAltX', 'summon-stone-golem', 'hordes', '召唤巨石魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-stone-golem-safeguarding', 'SummonStoneGolemAltY', 'summon-stone-golem', 'safeguarding', '召唤巨石魔像之守护', 'golem', 'spawn', 'cast-and-resummon', 'automatic', ['cooldown'], ['自动召唤并在死亡后重新召唤魔像', '处理技能冷却', '模拟魔像分担近战伤害']],
  ['summon-holy-relic', 'SummonHolyRelic', 'summon-holy-relic', 'base', '召唤圣物', 'holy-relic', 'spawn', 'cast-and-attack-hit-trigger', 'automatic', ['attack-hit', 'cooldown'], ['自动维持圣物', '攻击命中时触发圣物技能并处理冷却']],
  ['summon-holy-relic-conviction', 'SummonHolyRelicAltX', 'summon-holy-relic', 'conviction', '召唤圣物之信念', 'holy-relic', 'spawn', 'cast-and-attack-hit-trigger', 'automatic', ['attack-hit', 'cooldown'], ['自动维持圣物', '攻击命中时触发圣物技能并处理冷却']],
  ['summon-carrion-golem', 'SummonCarrionGolem', 'summon-carrion-golem', 'base', '召唤食腐魔像', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['自动召唤并在死亡后重新召唤魔像']],
  ['summon-carrion-golem-hordes', 'SummonCarrionGolemAltX', 'summon-carrion-golem', 'hordes', '召唤食腐魔像之军团', 'golem', 'spawn', 'cast-and-resummon', 'automatic', [], ['按可召唤数量上限自动召唤多个魔像', '在死亡后重新召唤魔像']],
  ['summon-carrion-golem-scavenging', 'SummonCarrionGolemAltY', 'summon-carrion-golem', 'scavenging', '召唤食腐魔像之拾荒', 'golem', 'spawn', 'cast-and-resummon', 'automatic', ['nearby-corpse'], ['自动召唤并在死亡后重新召唤魔像', '有尸体时模拟魔像吞噬与强化']],
  ['summon-skitterbots', 'SummonSkitterbots', 'summon-skitterbots', 'base', '召唤探测机兽', 'skitterbot', 'spawn', 'reservation', 'automatic', ['reservation'], ['模拟保留并自动维持机兽', '触发陷阱与地雷并应用来源定义的状态效果']],
  ['absolution', 'Absolution', 'absolution', 'base', '赦罪', 'sentinel-of-absolution', 'spawn', 'debuffed-enemy-kill', 'enemy-target', ['hit', 'debuffed-enemy-kill'], ['模拟命中并给敌人施加减益', '敌人在减益期间死亡时消耗尸体并召唤哨兵']],
  ['absolution-inspiring', 'AbsolutionAltX', 'absolution', 'inspiring', '赦罪之鼓舞', 'sentinel-of-absolution', 'spawn', 'debuffed-enemy-kill', 'enemy-target', ['hit', 'debuffed-enemy-kill'], ['模拟命中并给敌人施加减益', '敌人在减益期间死亡时消耗尸体并召唤哨兵']],
  ['vaal-absolution', 'VaalAbsolution', 'absolution', 'vaal', '瓦尔·赦罪', 'sentinel-of-absolution', 'upgrade', 'vaal-cast', 'existing-minion', ['souls', 'existing-minion'], ['检查可升级的赦罪哨兵', '升级现有哨兵并替换其持续时间']],
  ['summon-reaper', 'SummonReaper', 'summon-reaper', 'base', '召唤夺魂镰', 'reaper', 'spawn', 'cast', 'automatic', [], ['自动维持夺魂镰', '按来源减益其他召唤物并模拟其吞噬强化']],
  ['summon-reaper-revenants', 'SummonReaperAltX', 'summon-reaper', 'revenants', '召唤夺魂镰之亡魂', 'reaper', 'spawn', 'cast', 'automatic', [], ['自动维持夺魂镰', '按来源减益其他召唤物并模拟其吞噬强化']],
  ['summon-reaper-eviscerating', 'SummonReaperAltY', 'summon-reaper', 'eviscerating', '召唤夺魂镰之开膛', 'reaper', 'spawn', 'cast', 'automatic', [], ['自动维持夺魂镰', '按来源减益其他召唤物并模拟其吞噬强化']],
  ['holy-strike', 'HolyStrike', 'holy-strike', 'base', '神圣打击', 'holy-armament', 'spawn', 'attack-hit', 'enemy-target', ['attack-hit', 'main-hand-weapon'], ['模拟攻击命中并以主手武器生成神圣武装代理', '按持续时间移除武装']],
];

const excluded = {
  FleshOffering: 'Consumes corpses to buff existing minions and does not summon an actor.',
  BoneOffering: 'Consumes corpses to buff existing minions and does not summon an actor.',
  SpiritOffering: 'Consumes corpses to buff existing minions and does not summon an actor.',
  Convocation: 'Moves existing minions and does not summon an actor.',
  DarkPact: 'Uses existing skeletons as spell targets and does not summon an actor.',
  BodyswapAltX: 'Uses an existing minion as a target and does not summon an actor.',
};

function tableBody(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*\\{'));
  if (!match) return '';
  const open = source.indexOf('{', match.index);
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = open; index < source.length; index++) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return source.slice(open + 1, index);
  }
  throw new Error(`Unclosed Lua table ${key}`);
}

function luaString(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*("(?:\\\\.|[^"\\\\])*")'));
  return match ? JSON.parse(match[1]) : undefined;
}

function luaNumber(source, key) {
  const match = source.match(new RegExp('\\b' + key + '\\s*=\\s*([+-]?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][+-]?\\d+)?)'));
  return match ? Number(match[1]) : undefined;
}

function luaScalar(source, key) {
  const text = source.match(new RegExp('\\b' + key + '\\s*=\\s*(true|false)'))?.[1];
  return text === undefined ? undefined : text === 'true';
}

function listStrings(source) {
  return [...source.matchAll(/"((?:\\.|[^"\\])*)"/g)].map(match => JSON.parse(`"${match[1]}"`));
}

function trueKeys(source) {
  return [...source.matchAll(/([A-Za-z_]\w*)\s*=\s*true/g)].map(match => match[1]);
}

function tableKeyNames(source) {
  return [...source.matchAll(/\[\s*"([^"]+)"\s*\]\s*=\s*true/g)].map(match => match[1]);
}

function tableEnd(source, open) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = open; index < source.length; index++) {
    const character = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return index;
  }
  throw new Error('Unclosed Lua table');
}

function parseMap(source, pattern) {
  return Object.fromEntries([...source.matchAll(pattern)].map(match => [match[1], Number(match[2])]));
}

function parseLevelRows(source, stats) {
  const body = tableBody(source, 'levels');
  const rows = [];
  for (const match of body.matchAll(/^\s*\[(\d+)\] = \{/gm)) {
    const open = body.indexOf('{', match.index);
    const close = tableEnd(body, open);
    const raw = body.slice(open + 1, close);
    const firstField = raw.search(/\b(?:levelRequirement|manaMultiplier|manaReservationPercent|lifeReservationPercent|reservationPercent|cooldown|duration|soulPreventionDuration|vaalStoredUses|storedUses|attackSpeedMultiplier|castSpeed|baseMultiplier|damageEffectiveness|critChance|critMultiplier|cooldownRecovery|weaponType1|weaponType2|cost|statInterpolation)\s*=/);
    const preamble = firstField < 0 ? raw : raw.slice(0, firstField).replace(/,\s*$/, '');
    const values = preamble.split(',').map(value => value.trim()).filter(Boolean).map(Number);
    const interpolationBody = raw.match(/\bstatInterpolation\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
    const costBody = raw.match(/\bcost\s*=\s*\{([^}]*)\}/)?.[1] ?? '';
    const row = {
      level:Number(match[1]),
      levelRequirement:luaNumber(raw, 'levelRequirement'),
      values,
      statValues:Object.fromEntries(stats.slice(0, values.length).map((stat, index) => [stat, values[index]])),
      statInterpolation:[...interpolationBody.matchAll(/[+-]?(?:\d+\.?\d*|\.\d+)/g)].map(value => Number(value[0])),
      cost:parseMap(costBody, /([A-Za-z]+)\s*=\s*([+-]?(?:\d+\.?\d*|\.\d+))/g),
    };
    for (const [key, sourceKey] of [
      ['manaMultiplier', 'manaMultiplier'], ['manaReservationPercent', 'manaReservationPercent'],
      ['lifeReservationPercent', 'lifeReservationPercent'], ['reservationPercent', 'reservationPercent'],
      ['cooldown', 'cooldown'], ['duration', 'duration'],
      ['soulPreventionDuration', 'soulPreventionDuration'], ['vaalStoredUses', 'vaalStoredUses'],
      ['storedUses', 'storedUses'], ['attackSpeedMultiplier', 'attackSpeedMultiplier'],
      ['castSpeed', 'castSpeed'], ['baseMultiplier', 'baseMultiplier'],
      ['damageEffectiveness', 'damageEffectiveness'], ['critChance', 'critChance'],
      ['critMultiplier', 'critMultiplier'], ['cooldownRecovery', 'cooldownRecovery'],
    ]) {
      const value = luaNumber(raw, sourceKey);
      if (value !== undefined) row[key] = value;
    }
    rows.push(row);
  }
  assert.ok(rows.length > 0, 'Skill has no parsed level rows');
  assert.deepEqual(rows.map(row => row.level), rows.map((_, index) => index + 1), 'Non-contiguous skill level rows');
  for (const row of rows) {
    assert.ok(row.values.length <= stats.length, `Level ${row.level} has more values than skill stats`);
    assert.ok(row.statInterpolation.length === 0 || row.statInterpolation.length === row.values.length, `Level ${row.level} stat interpolation count mismatch: values=${row.values.length}, interpolation=${row.statInterpolation.length}`);
  }
  return rows;
}

function parseGemBlock(source) {
  const tags = trueKeys(tableBody(source, 'tags'));
  return {
    name:luaString(source, 'name'),
    baseTypeName:luaString(source, 'baseTypeName'),
    grantedEffectId:luaString(source, 'grantedEffectId'),
    secondaryGrantedEffectId:luaString(source, 'secondaryGrantedEffectId'),
    support:luaScalar(source, 'support') ?? false,
    tags,
  };
}

function parseSkillBlock(source) {
  const stats = listStrings(tableBody(source, 'stats'));
  const skillTypesBody = tableBody(source, 'skillTypes');
  const skillTypes = [...skillTypesBody.matchAll(/\[SkillType\.(\w+)\]\s*=\s*true/g)].map(match => match[1]);
  const constantStats = [...tableBody(source, 'constantStats').matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\}/g)]
    .map(match => [match[1], Number(match[2])]);
  const qualityStats = [...tableBody(source, 'qualityStats').matchAll(/\{\s*"([^"]+)"\s*,\s*([+-]?(?:\d+\.?\d*|\.\d+))\s*\}/g)]
    .map(match => [match[1], Number(match[2])]);
  return {
    name:luaString(source, 'name'),
    baseTypeName:luaString(source, 'baseTypeName'),
    description:luaString(source, 'description'),
    skillTypes,
    minionSkillTypes:[...tableBody(source, 'minionSkillTypes').matchAll(/\[SkillType\.(\w+)\]\s*=\s*true/g)].map(match => match[1]),
    cannotBeSupported:luaScalar(source, 'cannotBeSupported') ?? false,
    stats,
    constantStats:Object.fromEntries(constantStats),
    qualityStats:Object.fromEntries(qualityStats),
    weaponTypes:tableKeyNames(tableBody(source, 'weaponTypes')),
    baseEffectiveness:luaNumber(source, 'baseEffectiveness'),
    incrementalEffectiveness:luaNumber(source, 'incrementalEffectiveness'),
    castTime:luaNumber(source, 'castTime'),
    minionIds:listStrings(tableBody(source, 'minionList')),
    levelRows:parseLevelRows(source, stats),
  };
}

function parseActorBlock(source) {
  const result = {
    name:luaString(source, 'name'),
    life:luaNumber(source, 'life'),
    energyShield:luaNumber(source, 'energyShield'),
    armour:luaNumber(source, 'armour'),
    fireResist:luaNumber(source, 'fireResist'),
    coldResist:luaNumber(source, 'coldResist'),
    lightningResist:luaNumber(source, 'lightningResist'),
    chaosResist:luaNumber(source, 'chaosResist'),
    damage:luaNumber(source, 'damage'),
    damageSpread:luaNumber(source, 'damageSpread'),
    damageFixup:luaNumber(source, 'damageFixup'),
    baseDamageIgnoresAttackSpeed:luaScalar(source, 'baseDamageIgnoresAttackSpeed'),
    lifeScaling:luaString(source, 'lifeScaling'),
    hostile:luaScalar(source, 'hostile'),
    attackTime:luaNumber(source, 'attackTime'),
    attackRange:luaNumber(source, 'attackRange'),
    accuracy:luaNumber(source, 'accuracy'),
    weaponType1:luaString(source, 'weaponType1'),
    weaponType2:luaString(source, 'weaponType2'),
    limit:luaString(source, 'limit'),
    monsterTags:listStrings(tableBody(source, 'monsterTags')),
    skillList:listStrings(tableBody(source, 'skillList')),
  };
  return Object.fromEntries(Object.entries(result).filter(([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0)));
}

function actorCountMappings(skill) {
  const actorForStat=stat=>{
    if(/archer/.test(stat))return skill.minionIds.find(id=>/Archer/.test(id));
    if(/mage/.test(stat))return skill.minionIds.find(id=>/Caster|Mage/.test(id));
    if(/melee/.test(stat))return skill.minionIds.find(id=>/Melee/.test(id))||skill.minionIds.find(id=>id==='RaisedSkeleton');
    return skill.minionIds.length===1?skill.minionIds[0]:undefined;
  };
  const stats=Object.fromEntries(skill.stats.filter(stat=>/number_of_.*_to_summon/.test(stat))
    .map(stat=>[actorForStat(stat),stat]).filter(([actor])=>actor));
  const constants=Object.fromEntries(Object.keys(skill.constantStats).filter(stat=>/number_of_.*_to_summon/.test(stat))
    .map(stat=>[actorForStat(stat),stat]).filter(([actor])=>actor));
  const leader=skill.constantStats.number_of_leader_skeletons_to_summon;
  const meleeActor=skill.minionIds.find(id=>/Melee/.test(id));
  if(Number.isFinite(leader)&&meleeActor)constants[meleeActor]='number_of_leader_skeletons_to_summon';
  return {countStatsByActor:stats,countConstantStatsByActor:constants};
}

const [gemSource, minionSource, skillFiles] = await Promise.all([
  readFile(new URL('Gems.lua', root), 'utf8'),
  readFile(new URL('Minions.lua', root), 'utf8'),
  readdir(new URL('Skills/', root)).then(files => Promise.all(files.filter(file => file.endsWith('.lua')).map(async file => [file, await readFile(new URL(`Skills/${file}`, root), 'utf8')]))),
]);

const gemBlocks = new Map([...gemSource.matchAll(/^\t\["([^"]+)"\] = \{\n([\s\S]*?)\n\t\},/gm)]
  .map(match => [match[1], parseGemBlock(match[2])]));
const skills = new Map();
for (const [file, source] of skillFiles) {
  const matches = [...source.matchAll(/^skills\["([^"]+)"\] = \{/gm)];
  for (let index = 0; index < matches.length; index++) {
    const match = matches[index];
    const effect = match[1];
    skills.set(effect, {file:`Skills/${file}`, source:source.slice(match.index, matches[index + 1]?.index ?? source.length)});
  }
}
const actors = new Map([...minionSource.matchAll(/^minions\["([^"]+)"\] = \{\n([\s\S]*?)\n\}/gm)]
  .map(match => [match[1], parseActorBlock(match[2])]));

const sourceMinionEffects = new Set([...gemBlocks.values()]
  .filter(gem => !gem.support && gem.tags.includes('grants_active_skill') && gem.tags.includes('minion'))
  .map(gem => gem.grantedEffectId));
const sourceMinionCreatingEffects = new Set([...gemBlocks.values()]
  .filter(gem => !gem.support && gem.tags.includes('grants_active_skill'))
  .filter(gem => {
    const skillSource = skills.get(gem.grantedEffectId);
    if (!skillSource) return false;
    const skillTypes = [...tableBody(skillSource.source, 'skillTypes').matchAll(/\[SkillType\.(\w+)\]\s*=\s*true/g)]
      .map(match => match[1]);
    return skillTypes.includes('CreatesMinion') || skillTypes.includes('CreatesSentinelMinion');
  })
  .map(gem => gem.grantedEffectId));
const configuredEffects = definitions.map(([, effect]) => effect);
assert.equal(new Set(configuredEffects).size, configuredEffects.length, 'Duplicate configured effect');
for (const effect of Object.keys(excluded)) assert.ok(!configuredEffects.includes(effect), `Excluded effect also configured: ${effect}`);
const sourceActiveMinionGems = [...gemBlocks.entries()]
  .filter(([, gem]) => !gem.support && gem.tags.includes('grants_active_skill') && gem.tags.includes('minion'));
const gemMetadataForEffect = effect => {
  const match = [...gemBlocks.entries()].find(([, gem]) => gem.grantedEffectId === effect);
  assert.ok(match, `Missing Gems.lua entry for ${effect}`);
  return match[0];
};
const configuredMetadataIds = configuredEffects.map(gemMetadataForEffect);
const excludedMetadataIds = Object.keys(excluded).map(gemMetadataForEffect);
const sourceCreatorMetadataIds = [...gemBlocks.entries()]
  .filter(([, gem]) => !gem.support && gem.tags.includes('grants_active_skill') && sourceMinionCreatingEffects.has(gem.grantedEffectId))
  .map(([metadataId]) => metadataId);
assert.deepEqual(
  [...configuredMetadataIds].sort(),
  [...sourceCreatorMetadataIds].sort(),
  'PoB minion-creating gem metadata coverage changed. Review every gem variant in the importer.',
);
assert.deepEqual(
  [...configuredMetadataIds, ...excludedMetadataIds].sort(),
  sourceActiveMinionGems.map(([metadataId]) => metadataId).sort(),
  'PoB active minion-tagged gem metadata coverage changed. Classify every added or removed gem variant.',
);
assert.deepEqual(
  [...sourceMinionEffects].sort(),
  [...configuredEffects, ...Object.keys(excluded)].sort(),
  'PoB active minion-tagged gem coverage changed. Review new or removed gems in the importer.',
);
assert.deepEqual(
  [...sourceMinionCreatingEffects].sort(),
  [...configuredEffects].sort(),
  'PoB active minion-creating skill coverage changed. Review new or removed gems in the importer.',
);

const entries = definitions.map(([id, effect, family, variant, chineseName, kind, operation, trigger, placement, requirements, idleProxies]) => {
  const gemMatch = [...gemBlocks.entries()].find(([, gem]) => gem.grantedEffectId === effect);
  assert.ok(gemMatch, `Missing Gems.lua entry for ${effect}`);
  const [gemMetadataId, gem] = gemMatch;
  assert.ok(gem.tags.includes('grants_active_skill') && gem.tags.includes('minion') && !gem.support, `${effect} is not an active minion gem`);
  const skillSource = skills.get(effect);
  assert.ok(skillSource, `Missing Skills/*.lua definition for ${effect}`);
  const skill = {file:skillSource.file, ...parseSkillBlock(skillSource.source)};
  const countMappings=actorCountMappings(skill);
  const actorsById = new Map();
  const relatedMinionIds={};
  for (const relatedEffect of [effect, gem.secondaryGrantedEffectId].filter(Boolean)) {
    const relatedSource = skills.get(relatedEffect);
    const relatedSkill = relatedSource ? parseSkillBlock(relatedSource.source) : null;
    relatedMinionIds[relatedEffect]=relatedSkill?.minionIds??[];
    for (const actorId of relatedSkill?.minionIds ?? []) {
      const actor = actors.get(actorId);
      assert.ok(actor, `Missing Minions.lua actor ${actorId} used by ${relatedEffect}`);
      actorsById.set(actorId, actor);
    }
  }
  const gemVariant = /SkillGem[^"]+Alt[XY]/.test(gemMetadataId) ? 'transfigured' : gem.tags.includes('vaal') ? 'vaal' : 'base';
  return {
    id,
    name:chineseName,
    sourceFamily:family,
    variant,
    kind,
    operation,
    grantedEffect:effect,
    secondaryGrantedEffect:gem.secondaryGrantedEffectId ?? null,
    sourceVariant:gemVariant,
    idleSimulation:{trigger, placement, requirements, proxies:idleProxies},
    pob:{
      gemMetadataId,
      gemName:gem.name,
      baseTypeName:gem.baseTypeName,
      gemTags:gem.tags,
      skillTypes:skill.skillTypes,
      supportCompatibility:{gemTags:gem.tags, skillTypes:skill.skillTypes, cannotBeSupported:skill.cannotBeSupported},
      minionSkillTypes:skill.minionSkillTypes,
      allowedWeaponTypes:skill.weaponTypes,
      skillName:skill.name,
      description:skill.description,
      sourceFile:skill.file,
      cannotBeSupported:skill.cannotBeSupported,
      stats:skill.stats,
      constantStats:skill.constantStats,
      qualityStats:skill.qualityStats,
      baseEffectiveness:skill.baseEffectiveness ?? null,
      incrementalEffectiveness:skill.incrementalEffectiveness ?? null,
      castTime:skill.castTime ?? null,
      minionIds:relatedMinionIds[effect],
      secondaryMinionIds:gem.secondaryGrantedEffectId?relatedMinionIds[gem.secondaryGrantedEffectId]??[]:[],
      ...countMappings,
      actors:Object.fromEntries(actorsById),
      levelRows:skill.levelRows,
    },
  };
});

const excludedEntries = Object.fromEntries(Object.entries(excluded).map(([effect, reason]) => {
  const gem = [...gemBlocks.values()].find(value => value.grantedEffectId === effect);
  assert.ok(gem, `Missing excluded source gem ${effect}`);
  return [effect, {gemName:gem.name, reason}];
}));
const generated = `// Generated by tools/import-minion-gems.mjs from local PoB Gems.lua, Skills/*.lua and Minions.lua.
// Actor life and damage values are PoB monster scaling factors. Level rows retain their source stat columns.
export const MINION_GEM_EXCLUSIONS = ${JSON.stringify(excludedEntries, null, 2)};
export const MINION_GEM_DATA = ${JSON.stringify(entries, null, 2)};
`;

if (process.argv.includes('--check')) {
  const existing = (await readFile(output, 'utf8')).replaceAll('\r\n', '\n');
  assert.ok(existing === generated, 'Run node tools/import-minion-gems.mjs to update minion gem data');
} else {
  await writeFile(output, generated);
}
console.log(`${sourceCreatorMetadataIds.length} active minion-creating PoB gem entries map to ${entries.length} runtime summons; all ${sourceActiveMinionGems.length} active minion-tagged gem entries are classified, including ${Object.keys(excludedEntries).length} explicit non-summoning exclusions.`);
