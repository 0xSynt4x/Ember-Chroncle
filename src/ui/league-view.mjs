// 赛季抽象 UI：工艺面板 / 赛季遭遇 / 古灵祭坛 三分区，同一时间只展开一个
// （祭坛二选一、仪式贡品、终局试炼抉择出现时置顶，不会被分区藏住）。
// 纯字符串构建；所有按钮 data-action="league-*"，由 app 转 perform('league')。
// 材料只读 state.league 单库存（与面板扣费同一本账）。

import {
  LEAGUE_PANELS, ESSENCES, OILS as BLIGHT_OILS, ANOINT_RECIPES, HARVEST_CRAFTS,
  HARVEST_TAGS, LIFEFORCE_TYPES, BEAST_CRAFTS,
  METAMORPH_PARTS, EXPEDITION_MERCHANTS, EXPEDITION_ARTIFACTS,
  EXPEDITION_OFFERS, CATALYSTS, MATERIAL_NAMES, QUALITY_ENCHANTS,
  essenceById, essenceGuaranteedText,
} from '../game/league-panels.mjs';
import {LEAGUE_ENCOUNTERS} from '../game/league-encounters.mjs';
import {gearIconImg, currencyIcon, leagueIcon} from './poe-icon.mjs';
import {
  ELDRITCH_INFLUENCES, ELDRITCH_BOSSES, ELDRITCH_INVITATIONS,
  influenceProgress, canEnterBoss,
} from '../game/eldritch-atlas.mjs';

const esc = v => String(v ?? '').replace(/[&<>"']/g,
  c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const PANEL_ICON_KEYS = {
  essence: 'essences:hatred-7', anoint: 'oils:golden', harvest: 'lifeforce:wild',
  beast: 'beasts:farric-wolf-alpha', metamorph: 'catalysts:abrasive',
  expedition: 'material:expedition-logbook', catalyst: 'catalysts:turbulent',
};
const panelIcon = id => id === 'double-corruption' ? currencyIcon('vaal')
  : leagueIcon(PANEL_ICON_KEYS[id]);

function chip(action, id, label, {pressed = false, disabled = false, tip = '', cls = ''} = {}) {
  return `<button type="button" class="choice-chip league-chip${cls ? ` ${cls}` : ''}" data-action="${action}"`
    + (id === undefined ? '' : ` data-id="${esc(id)}"`)
    + ` aria-pressed="${pressed ? 'true' : 'false'}"`
    + (disabled ? ' disabled' : '')
    + (tip ? ` data-tip="${esc(tip)}"` : '')
    + `>${label}</button>`;
}

function row(...chips) {
  return `<div class="league-row">${chips.join('')}</div>`;
}

function group(title, body, note = '') {
  return `<div class="league-group"><h4 class="league-group-title">${esc(title)}`
    + (note ? `<span class="league-note">${esc(note)}</span>` : '')
    + `</h4>${body}</div>`;
}

const activePanel = state => LEAGUE_PANELS.some(p => p.id === state.panel)
  ? state.panel : 'essence';

// 目标装备：面板内可选（行囊 + 已装备，app 传入 targetItems）。
function targetRow(state) {
  // 铸造页：目标与中央装备同一件，只显示不另选（2026-12-30 拍板）。
  if (state.craftTarget !== undefined) {
    return group('目标装备', state.craftTarget
      ? `<div class="league-target-slot"><span class="league-target-icon" aria-hidden="true">${gearIconImg(state.craftTarget) || '◆'}</span><strong>${esc(state.craftTarget.name)}</strong></div>`
      : '<p class="league-empty">在左侧行囊 / 纸娃娃点选一件装备放到铸造台。</p>');
  }
  const items = state.targetItems || [];
  if (!items.length) {
    return group('目标装备', '<p class="league-empty">行囊与身上没有可加工的装备。</p>');
  }
  const selected = state.selectedItemId
    || state.selectedItem?.id || items[0].id;
  return group('目标装备', row(...items.slice(0, 24).map(item =>
    chip('league-item', item.id,
      `${esc(item.name)}${item.equipped ? '（已装备）' : ''}`,
      {pressed: item.id === selected, cls: 'league-item-chip'}))));
}

function selectedTarget(state) {
  const items = state.targetItems || [];
  const id = state.selectedItemId || state.selectedItem?.id;
  return items.find(i => i.id === id) || state.selectedItem || items[0] || null;
}

// ---- 工艺面板 ----
const ESSENCE_TIER_NAMES = ['全部', '低语', '嘶吼', '尖啸', '咆哮', '怒吼', '震怒', '震耳', '特殊'];

function essenceBody(state) {
  // 官方精华仓库页逐格对位（2026-12-30 用户贴图）：12 列格阵，
  // 左 12 种、右四列 8 种，每行阶级自左向右递减（震耳最左），
  // 中间爪痕纹章 + 下方中央装备位，特殊精华右下最右列纵排，
  // 其左一列为官方杂项槽。
  const stock = state.essences || {};
  const countOf = def => stock[def.key] || stock[def.id] || 0;
  // 官方种类顺序（wiki 精华表 A–E 组序，与仓库页行序一致）。
  const TYPE_ORDER = ['greed','contempt','hatred','woe','fear','anger','torment','sorrow',
    'rage','suffering','wrath','doubt','loathing','zeal','anguish','spite',
    'scorn','envy','misery','dread'];
  const typeOf = def => def.key.replace(/-\d+$/, '');
  const types = TYPE_ORDER.map(name =>
    ESSENCES.find(e => typeOf(e) === name)?.type).filter(t => t !== undefined);
  const cell = (def, col, rowIdx) => {
    const n = countOf(def);
    return chip('league-essence', def.key,
      `${leagueIcon(`essences:${def.key}`)}<span class="league-slot-count">${n || ''}</span>`,
      {pressed: state.selectedEssence === def.key, disabled: !n,
        cls: `lg-cell essence-cell${n ? '' : ' empty'}${n >= 3 && def.tier < 7 ? ' upgradeable' : ''}`,
        tip: `${def.nameZh} ×${n}${n >= 3 && def.tier < 7 ? ' · 可 3 合 1 升级' : ''}`})
      .replace('class="choice-chip', `style="grid-column:${col};grid-row:${rowIdx}" class="choice-chip`);
  };
  const cells = [];
  types.forEach((type, i) => {
    const defs = ESSENCES.filter(e => e.type === type)
      .sort((a, b) => b.tier - a.tier);
    if (i < 12) { // 左格阵：第 i+1 行，左对齐
      defs.forEach((def, j) => cells.push(cell(def, j + 1, i + 1)));
    } else { // 右四列：第 i-11 行，右对齐（3 阶组空出最左列）
      const startCol = 13 - defs.length;
      defs.forEach((def, j) => cells.push(cell(def, startCol + j, i - 11)));
    }
  });
  ['delirium','horror','insanity','hysteria'].forEach((name, i) => {
    const def = ESSENCES.find(e => e.key === `${name}-8`);
    if (def) cells.push(cell(def, 12, 9 + i));
  });
  const misc = [9, 10, 11, 12].map(r =>
    `<span class="lg-cell essence-cell misc" style="grid-column:11;grid-row:${r}" aria-hidden="true"></span>`).join('');
  const emblem = '<div class="essence-emblem" aria-hidden="true"><svg viewBox="0 0 120 210" preserveAspectRatio="xMidYMid meet">'
    + '<path d="M60 2 Q66 80 62 150 Q61 185 58 208 Q54 160 54 100 Q54 45 60 2Z"/>'
    + '<path d="M36 22 Q44 85 40 140 Q38 168 34 186 Q29 135 30 88 Q31 50 36 22Z"/>'
    + '<path d="M84 22 Q89 50 90 88 Q91 135 86 186 Q82 168 80 140 Q76 85 84 22Z"/>'
    + '<path d="M15 54 Q24 100 20 138 Q18 155 14 166 Q9 125 10 92 Q11 70 15 54Z"/>'
    + '<path d="M105 54 Q109 70 110 92 Q111 125 106 166 Q102 155 100 138 Q96 100 105 54Z"/></svg></div>';
  const target = selectedTarget(state);
  const slotItem = state.craftTarget !== undefined ? state.craftTarget : target;
  const itemSlot = `<div class="essence-item-slot" data-tip="${slotItem
      ? esc(slotItem.name) : '在左侧行囊 / 纸娃娃点选一件装备放到铸造台'}">`
    + (slotItem
      ? `<span class="essence-item-icon" aria-hidden="true">${gearIconImg(slotItem) || '◆'}</span>`
        + `<span class="essence-item-name">${esc(slotItem.name)}</span>`
      : '')
    + '</div>';
  const selected = state.selectedEssence && essenceById(state.selectedEssence);
  let preview = '';
  if (selected) {
    const text = target?.item ? essenceGuaranteedText(state.selectedEssence, target.item) : null;
    preview = `<p class="league-preview">${esc(selected.nameZh)} · 保证词缀：${text
      ? esc(text) : '对当前目标装备无保证词缀，换一件或换精华。'}</p>`;
  }
  const canUpgrade = selected && selected.tier < 7 && countOf(selected) >= 3;
  return group('精华仓库', `<div class="lg-stash-grid essence-stash">`
      + `${cells.join('')}${misc}${emblem}${itemSlot}</div>`)
    + (state.craftTarget === undefined ? targetRow(state) : '')
    + group('执行', preview + row(
      chip('league-apply', 'essence-upgrade', '升级精华（3 合 1）',
        {disabled: !canUpgrade,
          tip: selected
            ? (selected.tier >= 7 ? `${selected.nameZh}已是最高阶`
              : `3 枚${selected.nameZh}合成 1 枚下一阶（持有 ${countOf(selected)}）`)
            : '先选中一枚精华，3 枚同种同阶合成 1 枚下一阶'}),
      chip('league-apply', 'essence', '精华工艺 · 执行',
        {cls: 'league-apply'})));
}

function anointBody(state) {
  const oils = state.oils || {};
  const stock = `<div class="league-stock-slots">${BLIGHT_OILS.map(o =>
    `<span class="league-stock-slot${oils[o.id] ? '' : ' empty'}" data-tip="${esc(o.name)}×${oils[o.id] || 0}">`
    + `${leagueIcon(`oils:${o.id}`)}`
    + `<b>${oils[o.id] || 0}</b><span class="sr-only">${esc(o.name)}×${oils[o.id] || 0}</span></span>`).join('')}</div>`;
  const enoughOf = r => r.oils.every(id =>
    (oils[id] || 0) >= r.oils.filter(x => x === id).length);
  // 全配方 392 条：油够的优先展示（选中项恒展示），其余按油价升序补位，
  // 界面不堆 392 个按钮；攒够油后对应配方自动进入可展示区。
  const oilRank = id => BLIGHT_OILS.findIndex(o => o.id === id);
  const sorted = [...ANOINT_RECIPES].sort((a, b) =>
    (enoughOf(b) - enoughOf(a))
    || (Math.max(...a.oils.map(oilRank)) - Math.max(...b.oils.map(oilRank))));
  const shown = sorted.slice(0, 60);
  const selected = ANOINT_RECIPES.find(r => r.id === state.selectedRecipe);
  if (selected && !shown.includes(selected)) shown.unshift(selected);
  const recipes = shown.map(r => {
    const cost = r.oils.map(id => BLIGHT_OILS.find(o => o.id === id)?.name || id).join('+');
    const drops = r.oils.map(id =>
      `<span class="league-cost-icon">${leagueIcon(`oils:${id}`)}</span>`).join('');
    return chip('league-anoint-recipe', r.id,
      `<span class="league-recipe-name">${esc(r.notable)}</span><span class="league-recipe-cost">${drops}</span>`,
      {pressed: state.selectedRecipe === r.id, disabled: !enoughOf(r), cls: 'league-recipe-chip',
        tip: `${r.notable}（${cost}）：${r.desc}`});
  });
  return group('油库存', stock)
    + group('涂油配方', row(...recipes),
      `全配方 ${ANOINT_RECIPES.length} 条 · 油够的优先`)
    + targetRow(state)
    + group('执行', row(chip('league-apply', 'anoint', '涂油 · 执行', {cls: 'league-apply'})));
}

function harvestBody(state) {
  const lf = state.lifeforce || {};
  const stock = `<div class="league-stock-slots">${LIFEFORCE_TYPES.map(t =>
    `<span class="league-stock-slot${lf[t.id] ? '' : ' empty'}" data-tip="${esc(t.name)} ×${lf[t.id] || 0}">`
    + `${leagueIcon(`lifeforce:${t.id}`)}`
    + `<b>${lf[t.id] || 0}</b><span class="sr-only">${esc(t.name)} ×${lf[t.id] || 0}</span></span>`).join('')}</div>`;
  const crafts = HARVEST_CRAFTS.map(c => {
    const costText = Object.entries(c.cost)
      .map(([k, v]) => `${LIFEFORCE_TYPES.find(t => t.id === k)?.name || k} ${v}`).join(' ');
    const orbs = Object.entries(c.cost).map(([k, v]) =>
      `<span class="league-cost-orb"><span class="league-lifeforce-orb small" data-lf="${esc(k)}" aria-hidden="true"></span><b>${v}</b></span>`).join('');
    return chip('league-harvest-craft', c.id,
      `<span class="league-recipe-name">${esc(c.name)}</span>`
      + (orbs ? `<span class="league-recipe-cost">${orbs}</span>` : ''),
      {pressed: state.selectedCraft === c.id, cls: 'league-recipe-chip',
        tip: costText ? `${c.name}（${costText}）` : c.name});
  });
  const tagNames = {fire:'火焰',cold:'冰霜',lightning:'闪电',chaos:'混沌',
    physical:'物理',life:'生命',defence:'防御',speed:'速度',critical:'暴击',
    attack:'攻击',caster:'施法',resistance:'抗性'};
  const tagColors = {fire:'#e05252',cold:'#5b8fe0',lightning:'#e6c976',chaos:'#b06bc9',
    physical:'#c9b896',life:'#e05252',defence:'#8fa3b8',speed:'#2ea8a0',critical:'#ffb03a',
    attack:'#ef9180',caster:'#83b8f5',resistance:'#7ddfb0'};
  const tags = HARVEST_TAGS.map(t => chip('league-harvest-tag', t,
    `<span class="league-tag-dot" style="background:${tagColors[t] || '#9a7a42'}" aria-hidden="true"></span>${tagNames[t] || t}`,
    {pressed: state.selectedTag === t, cls: 'league-tag-chip'}));
  const quality = QUALITY_ENCHANTS.map(e =>
    chip('league-harvest-quality', e.id,
      `${e.slot === 'weapon' ? '武器' : '胸甲'}·${e.name}`,
      {pressed: state.selectedQualityType === e.id,
        tip: `${e.desc}（${Object.entries(e.cost)
          .map(([k, v]) => `${LIFEFORCE_TYPES.find(t => t.id === k)?.name || k} ${v}`).join(' ')}）`}));
  return group('生命力库存', stock)
    + group('庄园工艺', row(...crafts))
    + group('词缀类别', row(...tags))
    + group('品质附魔通道', row(...quality))
    + targetRow(state)
    + group('执行', row(chip('league-apply', 'harvest', '庄园工艺 · 执行', {cls: 'league-apply'})));
}

function beastBody(state) {
  const beasts = state.beasts || [];
  const crafts = BEAST_CRAFTS.map(c => {
    const n = beasts.filter(b => b.kind === c.beastKind).length;
    return chip('league-beast-craft', c.id,
      `${leagueIcon(`beasts:${c.beastKind}`)}<span class="league-recipe-name">${esc(c.name)}（${esc(c.beastName)} ×${n}）</span>`,
      {pressed: state.selectedBeastCraft === c.id,
        tip: `${c.beastName} ×${n}`});
  });
  const imprints = (state.imprints || []).map(im => chip('league-restore-imprint',
    im.id, `恢复印记：${esc(im.item?.name || '装备')}`));
  return group('野兽工艺', row(...crafts))
    + (imprints.length ? group('恢复印记', row(...imprints)) : '')
    + targetRow(state)
    + group('执行', row(chip('league-apply', 'beast', '野兽工艺 · 执行', {cls: 'league-apply'})));
}

function metamorphBody(state) {
  const parts = state.metamorphParts || [];
  const chips = METAMORPH_PARTS.map(p => {
    const mine = parts.filter(x => x.part === p.id);
    const max = mine.length ? Math.max(...mine.map(x => x.level || 0)) : 0;
    return chip('league-metamorph-part', p.id,
      `${leagueIcon(`parts:${p.id}`)}<span class="sr-only">${p.name}</span><span class="league-slot-count">×${mine.length}${mine.length ? ` · 最高 Lv.${max}` : ''}</span>`,
      {pressed: state.selectedPart === p.id, cls: 'league-slot-chip'});
  });
  const assembled = state.metamorph
    ? `<p class="league-preview">已组装 ${state.metamorph.parts?.length ?? 0} 个器官`
      + `${state.metamorph.mods?.length ? `：${state.metamorph.mods.map(esc).join('、')}` : ''}`
      + `，预计奖励 ${state.metamorph.rewards?.length ?? 0} 份。</p>` : '';
  return group('器官库存', row(...chips))
    + group('组装与领取', assembled + row(
      chip('league-apply', 'metamorph-assemble', '组装器官'),
      chip('league-apply', 'metamorph-claim', '领取奖励', {cls: 'league-apply'})));
}

function expeditionBody(state) {
  const merchant = EXPEDITION_MERCHANTS.some(m => m.id === state.selectedMerchant)
    ? state.selectedMerchant : 'tujen';
  const merchants = EXPEDITION_MERCHANTS.map(m =>
    chip('league-merchant', m.id, m.name, {pressed: merchant === m.id}));
  const artifacts = `<div class="league-stock-slots">${EXPEDITION_ARTIFACTS.map(a =>
    `<span class="league-stock-slot${state.expeditionArtifacts?.[a.id] ? '' : ' empty'}" data-tip="${esc(a.name)}×${state.expeditionArtifacts?.[a.id] || 0}">${leagueIcon(`artifacts:${a.id}`)}<b>${state.expeditionArtifacts?.[a.id] || 0}</b></span>`).join('')}</div>`;
  const coins = `<div class="league-stock-slots">${EXPEDITION_MERCHANTS.map(m =>
    `<span class="league-stock-slot${state.expeditionCoins?.[m.coin] ? '' : ' empty'}" data-tip="${esc(m.coinName)}×${state.expeditionCoins?.[m.coin] || 0}">${leagueIcon(`coins:${m.coin}`)}<b>${state.expeditionCoins?.[m.coin] || 0}</b></span>`).join('')}</div>`;
  const offers = EXPEDITION_OFFERS.filter(o => o.merchant === merchant).map(o => {
    const cost = Object.entries(o.cost)
      .map(([k, v]) => `${EXPEDITION_ARTIFACTS.find(a => a.id === k)?.name || k} ${v}`)
      .join(' ');
    const stock = state.expeditionStock?.[o.id] ?? 1;
    return chip('league-expedition-offer', o.id,
      `${esc(o.name)}（${cost} · 库存 ${stock}）`,
      {disabled: stock <= 0, tip: '点击直接购买'});
  });
  return group('商人', row(...merchants))
    + group('神器与货币',
      artifacts + coins)
    + group('货物（点击购买）', row(...offers), '常用货物子集')
    + group('刷新', row(chip('league-apply', 'expedition-reroll',
      `刷新货物（商人币 ×1，已刷新 ${state.expeditionRerolls?.[merchant] || 0} 次）`)));
}

function catalystBody(state) {
  const chips = CATALYSTS.map(c => chip('league-catalyst', c.id,
    `${leagueIcon(`catalysts:${c.id}`)}<span class="sr-only">${esc(c.name)}</span>`
    + `<span class="league-slot-count">×${state.catalysts?.[c.id] || 0}</span>`,
    {pressed: state.selectedCatalyst === c.id, cls: 'league-slot-chip',
      tip: `${c.name} ×${state.catalysts?.[c.id] || 0}`}));
  return group('催化剂库存', row(...chips))
    + targetRow(state)
    + group('执行', row(chip('league-apply', 'catalyst', '催化品质 · 执行',
      {cls: 'league-apply'})));
}

function doubleCorruptionBody(state) {
  const confirmed = state.corruptConfirmed === true;
  return group('双重腐化（与铸造页同一实现）',
    `<p class="league-preview">消耗 2 枚崇高石开启神庙祭坛：随机两条腐化结果，`
    + `装备可能损毁。</p>`
    + targetRow(state)
    + row(
      chip('league-corrupt-confirm', 'confirm',
        confirmed ? '已确认损毁风险（点击取消）' : '确认损毁风险',
        {pressed: confirmed}),
      chip('league-apply', 'double-corrupt', '执行双重腐化',
        {disabled: !confirmed, cls: 'league-apply'})));
}

const PANEL_BODIES = {
  essence: essenceBody, anoint: anointBody, harvest: harvestBody,
  beast: beastBody, metamorph: metamorphBody, expedition: expeditionBody,
  catalyst: catalystBody, 'double-corruption': doubleCorruptionBody,
};

function materialsBody(state) {
  const mats = state.materials || {};
  const chips = Object.entries(MATERIAL_NAMES).map(([id, name]) => {
    const n = mats[id] || 0;
    const tip = {
      'delirium-orb': '给地图仓库第一张地图上谵妄（数量/稀有提高，怪物强化）',
      'timeless-map': '开启永恒地图，产出永恒珠宝',
      'expedition-logbook': '开启探险日志，获得神器与商人币',
      'legion-emblem': '4 枚开启军团冲突',
      incubator: '击杀自动孵化（每 25 场一个）',
    }[id];
    return chip('league-material-use', id,
      `${leagueIcon(`material:${id}`)}<span class="league-slot-count">${n || ''}</span><span class="sr-only">${esc(name)}×${n}</span>`,
      {disabled: n <= 0, tip: `${name} ×${n} · ${tip}`, cls: 'lg-cell material-cell'});
  });
  return `<div class="league-materials" aria-label="赛季材料"><div class="lg-stash-grid materials-grid">${chips.join('')}</div></div>`;
}

export function leaguePanelsHtml(state = {}) {
  const panel = activePanel(state);
  const tabs = LEAGUE_PANELS.map(p => chip('league-panel', p.id,
    `<span class="league-tab-icon" aria-hidden="true">${panelIcon(p.id)}</span>${esc(p.name)}`,
    {pressed: panel === p.id, cls: 'league-tab'}));
  return `<section class="league-panels league-workshop" aria-label="赛季工艺面板">`
    + `<div class="league-stations" role="tablist" aria-label="赛季工坊站台">${tabs.join('')}</div>`
    + materialsBody(state)
    + PANEL_BODIES[panel](state)
    + `</section>`;
}

// ---- 赛季遭遇 ----
export function leagueEncountersHtml(state = {}) {
  const disabled = new Set(state.disabledEncounters || []);
  const level = state.level || 1;
  const chips = LEAGUE_ENCOUNTERS.map(e => {
    const locked = level < e.minLevel;
    const off = disabled.has(e.id);
    const label = `${esc(e.name)}${e.mapOnly ? '（地图）' : ''}`
      + (locked ? ` · ${e.minLevel} 级解锁` : off ? ' · 已关闭' : ' · 开启');
    return chip('league-encounter-toggle', e.id, label,
      {pressed: !off && !locked, disabled: locked,
        tip: `${e.name}：几率 ${Math.round(e.chance * 100)}%，${e.mapOnly ? '仅地图' : '剧情与地图'}出现。点击${off ? '开启' : '关闭'}。`});
  });
  return `<section class="league-encounters" aria-label="赛季遭遇">`
    + group('遭遇开关', row(...chips),
      '遭遇敌人强化并掉对应奖励')
    + `</section>`;
}

// 仪式贡品点选 + 终局试炼波次点选（待抉择时置顶显示）。
export function leaguePendingHtml(state = {}) {
  let html = '';
  const ritual = state.ritual;
  if (ritual && (ritual.tribute > 0 || ritual.offers?.length)) {
    const offers = (ritual.offers || []).map((o, i) =>
      chip('league-ritual-buy', String(i),
        `${esc(o.name)} ×${o.count}（贡品 ${o.cost}）`,
        {disabled: ritual.tribute < o.cost}));
    html += `<section class="league-pending" aria-label="祭祀贡品">`
      + group(`祭祀贡品 ${ritual.tribute}`,
        row(...offers, chip('league-ritual-reroll', 'reroll', '刷新奖励（贡品 20）',
          {disabled: ritual.tribute < 20})))
      + `</section>`;
  }
  const u = state.ultimatum;
  if (u?.pending) {
    html += `<section class="league-pending" aria-label="终局试炼">`
      + group(`终局试炼 · 第 ${u.wave} 波完成`,
        `<p class="league-preview">累积奖励 ${u.rewards.length} 份。继续下一波敌人显著强化，死亡全失。</p>`
        + row(chip('league-ultimatum-take', 'take', '拿走奖励', {cls: 'league-apply'}),
          chip('league-ultimatum-next', 'next', `继续第 ${u.wave + 1} 波`)))
      + `</section>`;
  } else if (u) {
    html += `<section class="league-pending" aria-label="终局试炼">`
      + `<p class="league-preview">终局试炼第 ${u.wave} 波进行中，累积奖励 ${u.rewards.length} 份。</p></section>`;
  }
  return html;
}

// ---- 古灵祭坛 ----
export function eldritchAltarHtml(state = {}) {
  const atlas = state.eldritch || state.atlas || {};
  const influences = Object.values(ELDRITCH_INFLUENCES).map(inf => {
    const p = influenceProgress(atlas, inf.id);
    return chip('league-influence', inf.id,
      `${inf.nameZh} · ${inf.forceZh} · 进度 ${p.current}/28`
      + (p.remaining ? ` · 还差 ${p.remaining} 张得邀请图` : ''),
      {pressed: atlas.influence === inf.id,
        tip: 'T14+ 地图首领计数，14/28 张掉邀请图；地图内出现祭坛二选一。'});
  });
  let altar = '';
  if (state.altar?.choices?.length === 2) {
    altar = group('异能祭坛 · 二选一', row(...state.altar.choices.map((c, i) =>
      chip('league-altar-choice', String(i),
        `＋${esc(c.upside.text)} ／ －${esc(c.downside.text)}`,
        {cls: 'league-altar-choice'}))));
  }
  const taken = state.altarRun?.choices || [];
  const takenHtml = taken.length
    ? group('本图已选祭坛效果', `<ul class="league-taken">${taken.map(c =>
      `<li>＋${esc(c.upside.text)} ／ －${esc(c.downside.text)}</li>`).join('')}</ul>`)
    : '';
  const bosses = Object.values(ELDRITCH_BOSSES).map(b => {
    const inv = ELDRITCH_INVITATIONS[b.invitation];
    const n = atlas.invitations?.[b.invitation] || 0;
    return chip('league-boss', b.id,
      `${esc(b.nameZh)}${atlas.defeated?.[b.id] ? ' ✓' : ''}（${esc(inv?.nameZh || '邀请图')} ×${n}）`,
      {disabled: !canEnterBoss(atlas, b.id),
        tip: `消耗 1 张邀请图挑战 ${b.level} 级首领；打不过不消耗。`});
  });
  return `<section class="league-eldritch" aria-label="古灵祭坛">`
    + group('古灵影响（地图装置）', row(...influences))
    + altar + takenHtml
    + group('古灵首领', row(...bosses))
    + `</section>`;
}

// 世界页只留遭遇/古灵（工艺已迁铸造页，2026-12-30 拍板）。
const SECTIONS = [
  {id: 'encounters', name: '赛季遭遇', icon: '▲'},
  {id: 'eldritch', name: '古灵祭坛', icon: '●'},
];

export function leagueViewHtml(state = {}) {
  if (state.mode === 'craft') return leaguePanelsHtml(state);
  const section = SECTIONS.some(s => s.id === state.section)
    ? state.section : 'encounters';
  const pending = leaguePendingHtml(state);
  const altarPending = state.altar?.choices?.length === 2
    ? eldritchAltarHtml(state) : '';
  const body = section === 'encounters' ? leagueEncountersHtml(state)
      : (altarPending || eldritchAltarHtml(state));
  const tabs = SECTIONS.map(s => chip('league-section', s.id,
    `<span class="league-tab-icon" aria-hidden="true">${s.icon}</span>${s.name}`,
    {pressed: section === s.id, cls: 'league-tab'}));
  return `<section class="league-view" aria-label="赛季">`
    + `<header class="league-head"><h3><span class="league-tab-icon" aria-hidden="true">✦</span>赛季</h3>`
    + row(...tabs) + `</header>`
    + pending
    + (section !== 'eldritch' ? altarPending : '')
    + body
    + `</section>`;
}
