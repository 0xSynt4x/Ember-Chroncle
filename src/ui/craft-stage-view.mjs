// 铸造舞台视图配置与纯函数：装备居中、通货环绕四边固定方位。
// 只管分组/确认清单/词缀变化比对，不碰铸造逻辑（可用与否由 app 层
// 用 currencyOperation/craftPreflight 算好后传进来渲染圆钮）。

// 左「基础」：日常洗练，顺序即肌肉记忆，不随数量/可用状态流动。
export const STAGE_LEFT = [
  'transmute', 'alteration', 'augment', 'regal', 'alchemy',
  'chaos', 'scour', 'blessed', 'chance', 'binding',
];
// 右「品质/插槽」：磨刀石/护甲片/玻璃弹珠/棱石/工匠/链接/幻色/制图钉，后悔石殿后。
export const STAGE_RIGHT = [
  'whetstone', 'armourer', 'bauble', 'gemcutter',
  'jeweller', 'fusing', 'chromatic', 'chisel', 'regret',
];
// 顶「特殊」：低频高价值（崇高/神圣/剥离/瓦尔/远古/魔镜/分裂/隐匿…）+ 地图特殊。
export const STAGE_TOP = [
  'exalt', 'divine', 'annul', 'vaal', 'sacred', 'ancient',
  'mirror', 'fracture', 'veiled-chaos', 'veiled-exalt', 'horizon', 'harbinger',
];
// 底「势力/异能/污秽/碎片」：成组通货，页签切换，避免四边塞爆。
export const STAGE_BOTTOM_TABS = [
  { id: 'influence', label: '势力', currencies: [
    'shaper', 'elder', 'crusader', 'redeemer', 'hunter', 'warlord', 'awakener', 'dominance',
  ] },
  { id: 'eldritch', label: '异能', currencies: [
    'eldritch-chaos', 'eldritch-exalt', 'eldritch-annul', 'conflict',
    'lesser-ember', 'lesser-ichor', 'greater-ember', 'greater-ichor',
    'grand-ember', 'grand-ichor', 'exceptional-ember', 'exceptional-ichor',
  ] },
  { id: 'tainted', label: '污秽', currencies: [
    'tainted-chaos', 'tainted-exalt', 'tainted-whetstone', 'tainted-armourer',
    'tainted-jeweller', 'tainted-fusing', 'tainted-chromatic',
    'tainted-teardrop', 'tainted-mythic',
  ] },
  { id: 'shards', label: '碎片', currencies: [
    'transmute-shard', 'alteration-shard', 'alchemy-shard', 'vaal-shard',
    'chaos-shard', 'regal-shard', 'annul-shard', 'exalt-shard',
    'fracture-shard', 'mirror-shard',
  ] },
];

// 贵重/不可逆清单（用户拍板）：单击先确认；Shift 连用整组只确认一次。
export const PRECIOUS_CURRENCIES = [
  'exalt', 'divine', 'annul', 'vaal', 'mirror',
  'fracture', 'ancient', 'awakener', 'dominance',
];
// 实际走确认弹窗的集合：贵重清单 + 既有确认的污秽神话石（保持原行为）。
export const CONFIRM_CURRENCIES = [...PRECIOUS_CURRENCIES, 'tainted-mythic'];

export function allStageCurrencyIds() {
  return [
    ...STAGE_LEFT, ...STAGE_RIGHT, ...STAGE_TOP,
    ...STAGE_BOTTOM_TABS.flatMap(tab => tab.currencies),
  ];
}

// 地图舞台简化版：同一方位，只留能加工地图的通货（底栏整组隐藏）。
export function stageSides(isMap, mapCurrencyIds) {
  const keep = ids => isMap ? ids.filter(id => mapCurrencyIds.includes(id)) : [...ids];
  return {
    left: keep(STAGE_LEFT),
    right: keep(STAGE_RIGHT),
    top: keep(STAGE_TOP),
    bottomTabs: isMap ? [] : STAGE_BOTTOM_TABS,
  };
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

const escAttr = value => String(value ?? '')
  .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// 舞台骨架。DOM 顺序左→顶→右→底（键盘焦点顺序），grid-area 决定视觉方位；
// 中央卡最后入 DOM、靠 grid-area 居中。renderOrb(id) 由 app 层提供圆钮 HTML。
export function craftStageView({
  isMap = false, centerHtml, renderOrb, bottomTab, repeatHtml = '', resultHtml = '',
  mapCurrencyIds = [],
}) {
  const sides = stageSides(isMap, mapCurrencyIds);
  const rail = (side, label, ids) => ids.length
    ? `<div class="craft-rail craft-rail-${side}" role="group" aria-label="${label}">${ids.map(renderOrb).join('')}</div>`
    : '';
  const activeTab = sides.bottomTabs.find(tab => tab.id === bottomTab) || sides.bottomTabs[0];
  const bottom = activeTab ? `<div class="craft-rail craft-rail-bottom">
      <div class="craft-bottom-tabs" role="tablist" aria-label="势力异能污秽通货">
        ${sides.bottomTabs.map(tab => `<button type="button" role="tab" class="craft-bottom-tab${tab.id === activeTab.id ? ' active' : ''}"
          data-action="craft-stage-tab" data-id="${tab.id}" aria-selected="${tab.id === activeTab.id}">${tab.label}</button>`).join('')}
      </div>
      <div class="craft-bottom-orbs" role="group" aria-label="${escAttr(activeTab.label)}通货">${activeTab.currencies.map(renderOrb).join('')}</div>
    </div>` : '';
  return `<section class="panel craft-stage${isMap ? ' craft-stage-map' : ''}" aria-label="${isMap ? '地图加工舞台' : '铸造舞台'}">
    ${rail('left', '基础通货', sides.left)}
    ${rail('top', '特殊通货', sides.top)}
    ${rail('right', '品质与插槽通货', sides.right)}
    ${bottom}
    <div class="craft-stage-center" data-drop="craft-stage">${centerHtml}</div>
    ${repeatHtml}${resultHtml}
  </section>`;
}

// 舞台下方页签：通货台 / 工艺台 / 揭露 / 腐化（内容沿用现有面板，只换容器）。
export const CRAFT_PANEL_TABS = [
  ['currency', '通货台'], ['bench', '工艺台'], ['unveil', '揭露'], ['corruption', '腐化'],
];

export function craftPanelTabs(active, { disabled = false } = {}) {
  return `<div class="craft-panel-tabs" role="tablist" aria-label="铸造面板">${CRAFT_PANEL_TABS.map(([id, label]) =>
    `<button type="button" role="tab" class="craft-panel-tab${id === active ? ' active' : ''}"
      data-action="craft-panel-tab" data-id="${id}" aria-selected="${id === active}"
      ${disabled && id !== 'currency' ? 'disabled' : ''}>${label}</button>`).join('')}</div>`;
}
