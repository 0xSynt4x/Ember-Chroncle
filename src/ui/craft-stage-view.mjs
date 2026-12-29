// 铸造通货页视图配置与纯函数：复刻 PoE 3.19 通货仓库页整页版式。
// 只管格位/确认清单/词缀变化比对，不碰铸造逻辑（可用与否由 app 层
// 用 currencyOperation/craftPreflight 算好后传进来渲染格子）。
//
// 格位对位（3.19 原版 9 列，一整页连续格阵、无分区分框）：
// - 上部 3 行：卷轴+品质行（左上两格原版传送/知识卷轴位，本作
//   无卷轴，幽灵图标占位不可点）、主通货行、碎片行（魔镜在
//   碎片行中段，原版位）。
// - 中部：竖长装备槽居中跨 2 列 4 行（原版物品槽），左侧插槽/
//   重铸/地图通货、右侧六势力崇高（原版位）。
// - 原版无专属槽的通货（异能/污秽/隐匿/觉醒者/支配/分裂/神圣基石/
//   瓦尔碎片等）进下部杂项行（原版杂项槽位置扩成整行区），
//   位置同样固定不流动。null = 原版空位/杂项空槽，渲染空槽占位。
export const SCROLL_SLOT_IDS = ['portal-scroll', 'wisdom-scroll'];
export const STASH_TOP = [
  ['portal-scroll', 'wisdom-scroll', null, null, null, 'whetstone', 'armourer', 'bauble', 'gemcutter'],
  ['transmute', 'alteration', 'augment', 'regal', 'alchemy', 'chaos', 'exalt', 'divine', 'chance'],
  ['transmute-shard', 'alteration-shard', 'alchemy-shard', 'regal-shard', 'chaos-shard', 'mirror', 'exalt-shard', 'annul-shard', 'mirror-shard'],
];
export const STASH_LEFT = [
  [null, 'jeweller', 'fusing', 'chromatic'],
  ['scour', 'blessed', 'regret', 'vaal'],
  ['annul', 'ancient', 'chisel', 'binding'],
  ['horizon', 'harbinger', 'sacred', 'fracture'],
];
export const STASH_RIGHT = [
  ['shaper', 'elder', 'crusader'],
  ['redeemer', 'hunter', 'warlord'],
  ['awakener', 'dominance', 'veiled-chaos'],
  ['veiled-exalt', 'fracture-shard', 'vaal-shard'],
];
export const STASH_EXTENSION = [
  ['eldritch-chaos', 'eldritch-exalt', 'eldritch-annul', 'conflict', 'lesser-ember', 'lesser-ichor', 'greater-ember', 'greater-ichor', 'grand-ember'],
  ['grand-ichor', 'exceptional-ember', 'exceptional-ichor', 'tainted-chaos', 'tainted-exalt', 'tainted-whetstone', 'tainted-armourer', 'tainted-jeweller', 'tainted-fusing'],
  ['tainted-chromatic', 'tainted-teardrop', 'tainted-mythic', null, null, null, null, null, null],
];
// 原版专属槽位（3.19）与扩展区清单，汇报/测试核对用。
export const ORIGINAL_SLOT_IDS = [
  ...STASH_TOP.flat(), ...STASH_LEFT.slice(0, 3).flat(),
  ...STASH_LEFT[3].slice(0, 2), ...STASH_RIGHT.slice(0, 2).flat(),
].filter(id => id && !SCROLL_SLOT_IDS.includes(id));
export const EXTENSION_IDS = [
  'sacred', 'fracture', ...STASH_RIGHT.slice(2).flat(),
  ...STASH_EXTENSION.flat(),
].filter(Boolean);
// 兼容旧引用：全部格位顺序表（DOM 顺序）
export const STASH_GRID = [
  ...STASH_TOP, ...STASH_LEFT, ...STASH_RIGHT, ...STASH_EXTENSION,
];

// 贵重/不可逆清单（用户拍板）：单击先确认；Shift 连用整组只确认一次。
export const PRECIOUS_CURRENCIES = [
  'exalt', 'divine', 'annul', 'vaal', 'mirror',
  'fracture', 'ancient', 'awakener', 'dominance',
];
// 实际走确认弹窗的集合：贵重清单 + 既有确认的污秽神话石（保持原行为）。
export const CONFIRM_CURRENCIES = [...PRECIOUS_CURRENCIES, 'tainted-mythic'];

export function allStageCurrencyIds() {
  return STASH_GRID.flat().filter(id => id && !SCROLL_SLOT_IDS.includes(id));
}

// 词缀行比对：rows 为 {label, text}（label 如「前 T2」「隐式」）。
// 完全相同=未变；同 label 不同 text=数值变化；其余 after=新增、before=移除。
export function diffRolls(before, after) {
  const pool = before.map((row, index) => ({ ...row, index, used: false }));
  const changed = [], added = [];
  for (const row of after) {
    const exact = pool.find(b => !b.used && b.label === row.label && b.text === row.text);
    if (exact) { exact.used = true; continue; }
    const sameLabel = pool.find(b => !b.used && b.label === row.label);
    if (sameLabel) { sameLabel.used = true; changed.push(row); continue; }
    added.push(row);
  }
  const removed = pool.filter(b => !b.used).map(({ label, text }) => ({ label, text }));
  return { added, removed, changed };
}

// 通货页骨架：照官方通货仓库页一整页 9 列连续格阵（10 行），
// 中央装备槽跨 2 列 4 行；不分区分框。地图加工保留同一格位，
// 不能加工地图的格子幽灵图标占位（原版空专属槽式），肌肉记忆不乱。
export function craftStageView({
  isMap = false, centerHtml, renderOrb, renderGhost = null,
  repeatHtml = '', resultHtml = '', mapCurrencyIds = [],
}) {
  const empty = '<span class="craft-cell-empty" aria-hidden="true"></span>';
  const cell = id => {
    if (!id) return empty;
    if (SCROLL_SLOT_IDS.includes(id)) return renderGhost ? renderGhost(id) : empty;
    if (isMap && !mapCurrencyIds.includes(id)) return renderGhost ? renderGhost(id) : empty;
    return renderOrb(id);
  };
  const rows = grid => grid.flat().map(cell).join('');
  const middle = STASH_LEFT.map((left, i) =>
    rows([left])
    + (i === 0 ? `<div class="craft-stage-center" data-drop="craft-stage">${centerHtml}</div>` : '')
    + rows([STASH_RIGHT[i]])).join('');
  return `<section class="panel craft-stage craft-stash-page${isMap ? ' craft-stage-map' : ''}" aria-label="${isMap ? '地图加工通货页' : '铸造通货页'}">
    <div class="craft-stash-grid">${rows(STASH_TOP)}${middle}${rows(STASH_EXTENSION)}</div>
    ${repeatHtml}${resultHtml}
  </section>`;
}

// 台面上方切换标签（2026-12-30 拍板）：仓库页签式，图标徽章+名，
// 切换即换台面。图标为内嵌线描（与全站 icon 同风格）。
export const CRAFT_PANEL_TABS = [
  ['currency', '通货台'], ['bench', '工艺台'], ['unveil', '揭露'], ['corruption', '腐化'], ['league', '赛季工艺'],
];
const TAB_ICON_PATHS = {
  currency: '<path d="m7 3-5 6 10 13L22 9l-5-6H7ZM2 9h20M7 3l5 19 5-19M7 9l5-6 5 6"/>',
  bench: '<path d="m13 3 8 8-4 4-8-8 4-4ZM11 9 3 17a2.8 2.8 0 0 0 4 4l8-8M7 4l3-3M20 14l3-3"/>',
  unveil: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.5"/>',
  corruption: '<path d="M12 2c1 6 7 8 7 13a7 7 0 0 1-14 0c0-3 2-5 4-7 0 4 2 4 2 4 2-3 1-7 1-10Z"/>',
  league: '<path d="M12 2 3 7v10l9 5 9-5V7Zm0 4-4 6 4 6 4-6Z"/>',
};
const tabIcon = id => `<svg class="icon craft-tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${TAB_ICON_PATHS[id] || ''}</svg>`;

export function craftPanelTabs(active) {
  return `<div class="craft-panel-tabs" role="tablist" aria-label="铸造面板">${CRAFT_PANEL_TABS.map(([id, label]) =>
    `<button type="button" role="tab" class="craft-panel-tab${id === active ? ' active' : ''}"
      data-action="craft-panel-tab" data-id="${id}" aria-selected="${id === active}"
      ><span class="craft-tab-medallion">${tabIcon(id)}</span><span class="craft-tab-label">${label}</span></button>`).join('')}</div>`;
}
