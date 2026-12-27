import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame, generateItem, perform} from '../src/core/engine.mjs';
import {HUNTS} from '../src/game/hunts.mjs';
import {legendChoices} from '../src/items/legends.mjs';
import {
  POB_UNIQUES, pobUniqueDefinition, pobUniqueLines, pobUniquesFor,
  pobUniquesForSlot, uniqueExclusionReason, uniqueInDropPool, uniqueLineAnnotation,
} from '../src/items/pob-uniques.mjs';
import {UNIQUE_LINE_NOTES, EXCLUDED_UNIQUE_IDS} from '../src/data/unique-line-registry.mjs';
import {post319UniqueVersion} from '../src/data/version-exclusions.mjs';
import {legendDetails, huntView} from '../src/ui/hunt-view.mjs';
import {legendView} from '../src/ui/legend-view.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';

const find = english => POB_UNIQUES.find(def => def.english === english);
const stubItem = def => ({
  uniqueId: def.id,
  uniqueValues: def.lines.map(line => line.ranges.map(({min, max}) => (min + max) / 2)),
});
const lineOf = (english, textPart) =>
  pobUniqueLines(stubItem(find(english))).find(line => line.original.includes(textPart));

test('注册表覆盖全部传奇且标注码与词条逐条对齐', () => {
  assert.equal(Object.keys(UNIQUE_LINE_NOTES).length, POB_UNIQUES.length);
  const counts = {};
  for (const def of POB_UNIQUES) {
    const codes = UNIQUE_LINE_NOTES[def.id];
    assert.equal(codes.length, def.lines.length, def.english);
    for (const code of codes) {
      assert.ok('.fcxv'.includes(code), `${def.english} 未知标注码 ${code}`);
      counts[code] = (counts[code] ?? 0) + 1;
    }
  }
  // 五类标注齐全：生效不标 / 纯外观 flavour / 工艺系统未开放 / 未生效 /
  // 不做系统。
  assert.ok(counts['.'] > 0 && counts.f > 0 && counts.c > 0 && counts.x > 0);
  assert.ok(counts.v > 0);
  assert.equal(Object.values(counts).reduce((a, b) => a + b, 0),
    POB_UNIQUES.reduce((sum, def) => sum + def.lines.length, 0));
});

test('排除名单与标注码同源：不做系统件与 3.20+ 新增不掉落，其余全进池', () => {
  const excluded = new Set(EXCLUDED_UNIQUE_IDS);
  assert.equal(excluded.size, EXCLUDED_UNIQUE_IDS.length);
  for (const def of POB_UNIQUES) {
    const hasSystemLine = [...UNIQUE_LINE_NOTES[def.id]].some(code => code === 'v');
    assert.equal(excluded.has(def.id), hasSystemLine, def.english);
    // 掉落只到 3.19（2026-12-27 定版）：3.20+ 新增同样不进池。
    const inPool = !hasSystemLine && !post319UniqueVersion(def.english);
    assert.equal(uniqueInDropPool(def), inPool, def.english);
    assert.equal(uniqueExclusionReason(def) === null, inPool, def.english);
  }
  assert.equal(POB_UNIQUES.filter(uniqueInDropPool).length, 915);
});

test('排除件不进任何获取渠道：掉落/王座兑换/远古石/污秽神话石/追猎', () => {
  for (const id of EXCLUDED_UNIQUE_IDS) {
    const def = pobUniqueDefinition(id);
    // 掉落与远古石重铸走部位池，王座兑换走 legendChoices，污秽神话石走基底池。
    assert.ok(!pobUniquesForSlot(def.slot).includes(def), def.english);
    assert.ok(!legendChoices(def.slot).includes(def), def.english);
    assert.ok(!pobUniquesFor(def.baseId).includes(def), def.english);
  }
  // 追猎奖励是写死名单，必须不在排除名单内。
  for (const hunt of HUNTS) {
    assert.ok(uniqueInDropPool(pobUniqueDefinition(hunt.uniqueId)), hunt.uniqueId);
  }
  // 王座兑换实操拒绝排除件。
  const s = createGame('witch', 20261226);
  s.level = 100; s.highestZone = 11; s.bosses[11] = 48; s.bossKills = 48;
  s.kills = 480; s.zoneKills[11] = 480; s.currency.ancient = 1;
  const beltimber = find('Beltimber Blade');
  const result = perform(s, 'legend', {slot: beltimber.slot, uniqueId: beltimber.id, weaponType: beltimber.weaponType});
  assert.equal(result.ok, false);
});

test('标注五类举例：生效不标、flavour 原文、工艺系统未开放、不做系统、未生效', () => {
  // 生效不标：mapped 词条与文本忠实生效词条（旧口径误标未生效的 283 条一类）。
  const mapped = lineOf('Lifesprig', '(8-12)% increased Spell Damage');
  assert.equal(mapped.note, null);
  assert.doesNotMatch(mapped.text, /未生效|不做/);
  const faithful = lineOf('Dusktoe', 'during any Flask Effect');
  assert.equal(faithful.mapped, false);
  assert.equal(faithful.note, null);
  assert.doesNotMatch(faithful.text, /未生效/);
  // flavour 原文展示不标。
  const flavour = lineOf('Gorebreaker', 'Extra gore');
  assert.equal(flavour.code, 'f');
  assert.equal(flavour.note, null);
  assert.equal(flavour.text, 'Extra gore');
  // 不做系统只剩位移；陷阱 / 地雷 / 旗帜 2026-12-27 已实施，相关词条生效不标。
  for (const [english, part] of [
    ['Fencoil', 'Supported by Level 8 Trap'],
    ['Tremor Rod', 'Blastchain Mine'],
    ['Perfidy', 'placed Banner'],
  ]) {
    const line = lineOf(english, part);
    assert.equal(line.code, '.', `${english}: ${line.original}`);
    assert.equal(line.note, null, `${english}: ${line.original}`);
    assert.doesNotMatch(line.text, /不做|未生效/, `${english}: ${line.text}`);
  }
  assert.match(lineOf('Beltimber Blade', 'Movement Skill Recently').text, /（本游戏不做位移）/);
  // B1 死键接线后 mapped 附加混沌伤害已生效，不再标未生效。
  const wired = lineOf("Apep's Slumber", 'Adds (50-55) to (72-80) Chaos Damage');
  assert.equal(wired.mapped, true);
  assert.equal(wired.note, null);
  // 工艺系统未开放：附魔/涂油/熔炉树/洗词限制逐类标注，整件仍进掉落池。
  for (const [english, part] of [
    ["Serle's Masterwork", 'Can be Enchanted'],
    ["Serle's Masterwork", 'Runesmithing Enchantments'],
    ['The Redblade', 'Crucible Passive Skill Tree'],
    ['Sporeguard', 'anointed by Cassia'],
    ['The Will of Xoph', 'Cannot roll Modifiers of Non-Fire'],
    ['Moonsorrow', 'Cannot roll Caster Modifiers'],
    ["Ixchel's Temptation", 'Maximum Quality is 200%'],
  ]) {
    const line = lineOf(english, part);
    assert.equal(line.code, 'c', `${english}: ${line.original}`);
    assert.equal(line.note, '工艺系统未开放', `${english}: ${line.original}`);
    assert.match(line.text, /（工艺系统未开放）/, `${english}: ${line.text}`);
    // 工艺类整件进池仅限 3.19 及以前；3.20+ 新增件按版本剔除。
    assert.equal(uniqueInDropPool(find(english)), !post319UniqueVersion(english), english);
  }
  // flavour 真未实现标未生效，不冒充纯外观。
  for (const [english, part] of [
    ['Replica Bated Breath', 'Fishing Pool Consumption'],
    ['Soulbound', 'Lose no Experience'],
  ]) {
    const line = lineOf(english, part);
    assert.equal(line.code, 'x', `${english}: ${line.original}`);
    assert.match(line.text, /（未生效）/, `${english}: ${line.text}`);
  }
  // flavour 已真生效不标：Venarius 全影响力、已实现系统状态描述。
  for (const [english, part] of [
    ["Venarius' Astrolabe", 'Has Elder, Shaper and all Conqueror Influences'],
    // 2026-12-27 特殊规则批：Eternal Struggle 双势力标记已真生效。
    ['The Eternal Struggle', 'Searing Exarch Item'],
    ['The Eternal Struggle', 'Eater of Worlds Item'],
    ['Legacy of the Rose', 'Maximum 10 Remembrance'],
    ['The Hungry Loop', 'Has not Consumed any Gems'],
  ]) {
    const line = lineOf(english, part);
    assert.equal(line.code, '.', `${english}: ${line.original}`);
    assert.equal(line.note, null, `${english}: ${line.original}`);
  }
  // 2026-12-27 空间批：光照按 ES 已真实现，不再标未生效。
  assert.equal(lineOf('Incandescent Heart',
    'Light Radius is based on Energy Shield').code, '.');
  // B13 刷新后 Apep's Slumber 中毒回复已真生效，不再标未生效。
  assert.equal(lineOf("Apep's Slumber", 'Regenerate 80 Energy Shield').note, null);
});

test('B2-B8 新通道词条不再误标未生效：条件求值/授予触发/插槽注入/状态模块/深渊/elder-shaper', () => {
  const cases = [
    // 条件求值（Lifesprig 回复、Dreadsurge 敌人抗性）。
    ['Lifesprig', 'Regenerate'],
    ['Dreadsurge', 'ignore Enemy Monster Fire Resistance'],
    // 授予技能描述符。
    ['Jack, the Axe', 'Grants Level 20 Thirst for Blood'],
    // 插槽辅助注入。
    ['The Screaming Eagle', 'supported by Level 2 Chance to Flee'],
    // B8 系统联动（诅咒命中）。
    ['Dreadarc', 'Curse Enemies with Flammability on Hit'],
    // 深渊孔系统。
    ['Spinesnatch', 'per socketed Murderous Eye Jewel'],
    // elder-shaper 模块。
    ['Voidforge', 'Your Elemental Damage can Shock'],
    // 拼接尾巴与上一条一起求值。
    ['The Desecrated Chalice', 'used an Amethyst Flask Recently'],
  ];
  for (const [english, part] of cases) {
    const line = lineOf(english, part);
    assert.equal(line.note, null, `${english}: ${line.original}`);
    assert.doesNotMatch(line.text, /未生效/, `${english}: ${line.text}`);
  }
  // Mirebough 的 Cluster Trap（单数原文）插槽辅助注入已生效。
  assert.equal(lineOf('Mirebough', 'Cluster Trap').note, null);
  assert.doesNotMatch(lineOf('Mirebough', 'Cluster Trap').text, /不做|未生效/);
  // 二次刷新后未生效只剩真未实现：五类计数与注册表头注一致。
  const counts = {};
  for (const codes of Object.values(UNIQUE_LINE_NOTES))
    for (const code of codes) counts[code] = (counts[code] ?? 0) + 1;
  assert.equal(counts.x, 79); // 2026-12-27 陷阱/地雷/旗帜恢复批后
  assert.equal(counts["."], 6285);
  assert.equal(counts.f, 21);
  assert.equal(counts.c, 38);
  assert.equal(counts.v, 22);
});

test('图鉴详情按注册表标注，排除件显示不掉落原因', () => {
  const fencoil = legendDetails(find('Fencoil'));
  assert.doesNotMatch(fencoil, /不掉落/);
  assert.match(fencoil, /生效　Socketed Gems are Supported by Level 8 Trap/);
  const beltimber = legendDetails(find('Beltimber Blade'));
  assert.match(beltimber, /不掉落 · 本游戏不做位移/);
  assert.match(beltimber, /本游戏不做位移　Skills fire 2 additional Projectiles/);
  const lifesprig = legendDetails(find('Lifesprig'));
  assert.doesNotMatch(lifesprig, /不掉落/);
  // 条件求值接线后 Regenerate 在图鉴里标「生效」。
  assert.match(lifesprig, /生效　Regenerate/);
  assert.doesNotMatch(lifesprig, /未生效/);
  // 文本忠实生效的未映射词条在图鉴里标「生效」而非旧口径的「未生效」。
  assert.match(legendDetails(find('Dusktoe')), /生效　\+50% to Chaos Resistance during any Flask Effect/);
  // 工艺类在图鉴里标「工艺系统未开放」；Serle's 为 3.25 新增，
  // 按只到 3.19 显示不掉落原因。
  const serle = legendDetails(find("Serle's Masterwork"));
  assert.match(serle, /工艺系统未开放　Can be Enchanted by a Kalguuran Runesmith/);
  assert.match(serle, /不掉落 · 3\.25\.0 新增，本作只到 3\.19/);
  // 图鉴列表里排除件只出现在「其他传奇」归档并带不掉落原因，不可选中兑换。
  const s = createGame('witch', 20261226);
  s.level = 100; s.highestZone = 11; s.bosses[11] = 48; s.bossKills = 48;
  s.kills = 480; s.zoneKills[11] = 480; s.currency.ancient = 1;
  const view = legendView(s, 'body', undefined, find("Bronn's Lithe").id);
  assert.match(view.body, /其他传奇（物等不足或不掉落）/);
  assert.match(view.body, /不掉落 · 本游戏不做位移/);
  assert.ok(!view.body.includes(`data-action="legend-pick" data-id="${find("Bronn's Lithe").id}"`));
  assert.match(view.actions, /disabled/);
});

test('文案口径：追猎不称独占、wardrobe 排除件显示不掉落原因而非限定', () => {
  const s = createGame('witch', 20261226);
  const hunt = huntView(s);
  assert.doesNotMatch(hunt, /独占/);
  assert.match(hunt, /3 款追猎传奇/);
  assert.match(hunt, /也进常规掉落池/);
  // 追猎 3 件保留进池（与文案一致）。
  for (const {uniqueId} of HUNTS) assert.ok(uniqueInDropPool(pobUniqueDefinition(uniqueId)));
  const esc = text => String(text);
  const beltimber = generateItem(s, 100, 'unique', 'weapon', 'sword', find('Beltimber Blade').id);
  const card = itemDetail(s, beltimber, null, esc, {detail: true}).html;
  assert.match(card, /不掉落 · 本游戏不做位移/);
  assert.doesNotMatch(card, />限定</);
  const fencoil = generateItem(s, 100, 'unique', 'weapon', 'staff', find('Fencoil').id);
  assert.match(itemDetail(s, fencoil, null, esc, {detail: true}).html, /常规掉落/);
  const lifesprig = generateItem(s, 100, 'unique', 'weapon', 'wand', find('Lifesprig').id);
  assert.match(itemDetail(s, lifesprig, null, esc, {detail: true}).html, /常规掉落/);
});

test('标注与 uniqueLineAnnotation 一致（全量抽查口径）', () => {
  for (const def of POB_UNIQUES) {
    for (const [index, line] of pobUniqueLines(stubItem(def)).entries()) {
      const {code, note} = uniqueLineAnnotation(def, index);
      assert.equal(line.code, code, `${def.english} ${line.original}`);
      assert.equal(line.note, note, `${def.english} ${line.original}`);
      assert.equal(line.text.includes('（未生效）'), note === '未生效', `${def.english} ${line.text}`);
      assert.equal(line.text.includes('（工艺系统未开放）'), note === '工艺系统未开放', `${def.english} ${line.text}`);
    }
  }
  // 排除件仍可被指定生成（图鉴/测试路径），只是不进任何获取渠道。
  const s = createGame('witch', 20261226);
  const item = generateItem(s, 100, 'unique', 'weapon', 'staff', find('Fencoil').id);
  assert.equal(item.uniqueId, find('Fencoil').id);
});
