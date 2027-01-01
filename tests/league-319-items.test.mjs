import test from 'node:test';
import assert from 'node:assert/strict';
import {POB_UNIQUES} from '../src/data/pob-unique-data.mjs';
import {UNIQUE_LINE_NOTES} from '../src/data/unique-line-registry.mjs';
import {uniqueLineAnnotation} from '../src/items/pob-uniques.mjs';
import {uniqueLineStats} from '../src/items/unique-effects.mjs';
import {translatedLineText} from '../src/items/equipment-text.mjs';
import {
  PANTHEON_GODS, PANTHEON_UNMODELED_TEXTS, pantheonEffects,
  campaignRewardStats, labyrinthTier,
} from '../src/game/campaign-rewards.mjs';
import {DOUBLE_CORRUPT_COST, corruptionError} from '../src/items/corruption.mjs';
import {corruptionView} from '../src/ui/corruption-view.mjs';
import {ACT_FINAL_ZONES} from '../src/core/data.mjs';
import {createGame, generateItem, getStats, labyrinthReady, perform} from '../src/core/engine.mjs';
import {equipGemAttributes} from './gem-attribute-fixtures.mjs';

// 赛季抽象批（2026-12-30 拍板，docs/边界.md）：
// Lycosidae/Perfidy 按 3.19 版、改版词条不要；万神殿无模型条目留着
// 标注不生效；女神祭品去掉、直接选迷宫；双重腐化 2 崇高开面板。

const unique = english => {
  const def = POB_UNIQUES.find(entry => entry.english === english);
  assert.ok(def, `${english} 不在传奇数据里`);
  return def;
};
const lineTexts = def => def.lines.map(line =>
  `${line.implicit ? 'implicit' : 'explicit'}: ${line.text}`);

test('Lycosidae 是 3.19 版词条，无 3.25 Retaliation 行', () => {
  const def = unique('Lycosidae');
  assert.equal(def.baseName, 'Rawhide Tower Shield');
  assert.deepEqual(lineTexts(def), [
    'implicit: +(10-20) to maximum Life',
    'explicit: +(120-160) to Armour',
    'explicit: +(30-40) to maximum Life',
    "explicit: Your hits can't be Evaded",
    'explicit: +(3-5)% Chance to Block',
    // 3.19 反击口径；3.25 改版为
    // "Adds 250 to 300 Cold Damage to Retaliation Skills"。
    'explicit: Adds 250 to 300 Cold Damage to Counterattacks',
  ]);
  assert.ok(!def.lines.some(line => /Retaliation|Valour/.test(line.text)),
    'Lycosidae 仍带 3.25 改版词条');
});

test('Perfidy 是 3.19 版词条，无 3.25 Valour 行', () => {
  const def = unique('Perfidy');
  assert.equal(def.baseName, 'Glorious Plate');
  assert.deepEqual(lineTexts(def), [
    // 3.19 双旗帜口径；3.25 改版为 "Having a placed Banner does not
    // prevent you gaining Valour" + "(25-50)% increased Valour gained"。
    'explicit: You can have up to 2 Banners',
    'explicit: (25-40)% increased Melee Damage',
    'explicit: +(60-90) to maximum Life',
    'explicit: Melee Hits grant 1 Stage to Banners, up to 5 per second',
    'explicit: <Two random Banner buff mods>',
  ]);
  assert.ok(!def.lines.some(line => /Valour|placed Banner/.test(line.text)),
    'Perfidy 仍带 3.25 改版词条');
});

test('Lycosidae/Perfidy 标注注册表与词条逐条对齐，未结算行如实标未生效', () => {
  const problems = [];
  for (const english of ['Lycosidae', 'Perfidy']) {
    const def = unique(english);
    const notes = UNIQUE_LINE_NOTES[def.id];
    if (!notes || notes.length !== def.lines.length)
      problems.push(`${english}: 注册表标注 ${JSON.stringify(notes)} `
        + `(${notes?.length ?? 0} 位) 与词条 ${def.lines.length} 条不对齐`);
    def.lines.forEach((line, index) => {
      if (line.mapped) return;
      // 未映射行要么经文本通道真结算，要么标注「未生效」；
      // 标成生效（.）却无结算就是假生效。
      const settled = uniqueLineStats(line.text) != null;
      const {code, note} = uniqueLineAnnotation(def, index);
      if (!settled && note !== '未生效')
        problems.push(`${english}[${index}] "${line.text}": `
          + `无结算映射，标注码 ${code} 却未标未生效`);
    });
  }
  assert.deepEqual(problems, []);
});

test('Lycosidae/Perfidy 未映射词条有中文显示文本，不回退英文', () => {
  const problems = [];
  for (const english of ['Lycosidae', 'Perfidy']) {
    for (const line of unique(english).lines) {
      if (line.mapped) continue; // 映射行按中文 label 渲染
      if (!translatedLineText(line.text))
        problems.push(`${english}: "${line.text}" 无中文翻译，界面回退英文`);
    }
  }
  assert.deepEqual(problems, []);
});

test('万神殿无模型条目留着并标注（未生效），有模型条目不误标', () => {
  assert.deepEqual([...PANTHEON_UNMODELED_TEXTS], [
    '闪避已连锁的投射物',
    '20% 几率少承受 50% 范围击中伤害',
    '流血时移动不会使你承受额外伤害',
    '身上有至少 5 层腐化之血时，不会被施加腐化之血',
  ]);
  // 每条标注都对应真实存在的万神殿效果原文（不是孤儿标注）。
  const effectTexts = PANTHEON_GODS.flatMap(god => [
    ...god.base, ...god.upgrades.flatMap(upgrade => upgrade.effects),
  ]).map(effect => effect.text);
  for (const text of PANTHEON_UNMODELED_TEXTS)
    assert.ok(effectTexts.includes(text), `标注条目不在万神殿数据里: ${text}`);

  // 激活对应神（含升级）时，展示行带（未生效）后缀。
  const cases = [
    // [majorId, minorId, upgrades, 应标注的原文]
    ['lunaris', null, ['lunaris-3'], '闪避已连锁的投射物'],
    ['solaris', null, [], '20% 几率少承受 50% 范围击中伤害'],
    [null, 'ralakesh', [], '流血时移动不会使你承受额外伤害'],
    [null, 'ralakesh', ['ralakesh-1'],
      '身上有至少 5 层腐化之血时，不会被施加腐化之血'],
  ];
  for (const [major, minor, upgrades, text] of cases) {
    const {lines} = pantheonEffects(major, minor, upgrades);
    assert.ok(lines.includes(`${text}（未生效）`),
      `${major ?? minor}: 未标注 ${text}，实际行: ${lines.join(' / ')}`);
    assert.ok(!lines.includes(text), `${major ?? minor}: ${text} 出现未标注原文`);
  }

  // 同一激活里有模型的条目不带标注；汇总入口同样带标注。
  const solaris = pantheonEffects('solaris', 'ralakesh', ['ralakesh-1']);
  assert.ok(solaris.lines.includes('附近只有一个敌人时，获得 6% 额外物理伤害减免'));
  const summary = campaignRewardStats({
    majorGod: 'solaris', minorGod: 'ralakesh',
    pantheonUpgrades: ['ralakesh-1'],
  });
  for (const text of PANTHEON_UNMODELED_TEXTS.slice(1))
    assert.ok(summary.lines.includes(`${text}（未生效）`),
      `campaignRewardStats 未标注 ${text}`);
});

test('永恒迷宫不要女神祭品：数据层不要求，引擎零祭品可完成且不扣', () => {
  assert.equal(labyrinthTier('eternal').requiresOffering, false);

  const s = createGame('ranger', 31901);
  s.level = 100;
  for (const slot of ['helmet','gloves','boots','belt','amulet','ring1','ring2'])
    s.equipment[slot] = generateItem(s, 80, 'rare', slot);
  // Replacing a weapon does not transfer its gems in production. Keep the
  // fixture's real starter gem socketed in an attribute-legal fixed bow.
  const starterSockets = s.equipment.weapon.sockets;
  s.equipment.weapon = generateItem(s, 80, 'unique', 'weapon', 'bow', "pob/unique/bow/Death's Harp");
  s.equipment.weapon.sockets = starterSockets;
  equipGemAttributes(s);
  for (const g of Object.values(s.gemInstances)) g.level = 20;
  assert.equal(getStats(s).gemLayout.mainActive, true, 'fixture has a usable socketed attack');
  assert.equal(labyrinthReady(s, labyrinthTier('eternal')).ready, true,
    'fixture passes the unchanged combat-readiness gates');
  for (const zone of ACT_FINAL_ZONES) s.bosses[zone] = 1;
  s.offerings = 0;
  for (const id of ['normal', 'cruel', 'merciless']) {
    const result = perform(s, 'labyrinth', {id});
    assert.ok(result.ok, `${id}: ${result.message}`);
  }
  const eternal = perform(s, 'labyrinth', {id: 'eternal'});
  assert.ok(eternal.ok, `零祭品进永恒迷宫被拒: ${eternal.message}`);
  assert.deepEqual(s.labyrinths, ['normal', 'cruel', 'merciless', 'eternal']);
  assert.equal(s.offerings, 0);
});

test('双重腐化收 2 崇高：常量、面板文案与实际扣费一致，不收神圣/瓦尔', () => {
  assert.deepEqual(DOUBLE_CORRUPT_COST, {exalt: 2});

  const fixture = () => {
    const s = createGame('scion', 31902);
    s.level = 100;
    const item = generateItem(s, 100, 'rare', 'ring1');
    s.inventory = [item];
    return {s, item};
  };

  // 面板按钮写崇高石 ×2。
  {
    const {s, item} = fixture();
    s.currency.exalt = 2;
    const html = corruptionView(s, item, text => text);
    assert.ok(html.includes('崇高石 ×2'), `面板未写崇高石 ×2: ${html}`);
  }

  // 只有 1 崇高（神圣/瓦尔再多也不行）：拒绝且不扣任何通货。
  {
    const {s, item} = fixture();
    Object.assign(s.currency, {exalt: 1, divine: 99, vaal: 99});
    assert.match(corruptionError(s, item), /2 颗崇高石/);
    const result = perform(s, 'double-corrupt', {id: item.id, confirm: true});
    assert.equal(result.ok, false, result.message);
    assert.deepEqual(
      {exalt: s.currency.exalt, divine: s.currency.divine, vaal: s.currency.vaal},
      {exalt: 1, divine: 99, vaal: 99});
    assert.ok(s.inventory.includes(item), '拒绝时装备不应被销毁');
  }

  // 恰好 2 崇高、零神圣零瓦尔：可开启，扣满 2 崇高。
  {
    const {s, item} = fixture();
    Object.assign(s.currency, {exalt: 2, divine: 0, vaal: 0});
    assert.equal(corruptionError(s, item), '');
    const result = perform(s, 'double-corrupt', {id: item.id, confirm: true});
    assert.ok(result.ok, result.message);
    assert.deepEqual(
      {exalt: s.currency.exalt, divine: s.currency.divine, vaal: s.currency.vaal},
      {exalt: 0, divine: 0, vaal: 0});
  }
});
