// 铸造舞台视图配置与纯函数：装备居中、通货按 PoE 通货仓库页固定格位。
// 只管分组/确认清单/词缀变化比对，不碰铸造逻辑（可用与否由 app 层
// 用 currencyOperation/craftPreflight 算好后传进来渲染圆钮）。

// 通货仓库页固定格位（用户 2026-12-28 实机反馈：四边环绕不方便，改 PoE 原版
// Currency Stash Tab 排法）。10 列 × 7 行 = 70 格，位置永不流动：
// 第1行基础洗练按原版相对位置（蜕变/改造/增幅/富豪/点金/混沌/崇高/神圣/剥离/重铸），
// 第2行祝福/机会/绑定/瓦尔/远古/魔镜/分裂/神圣基石/隐匿，第3行品质与插槽+地图通货，
// 第4行势力崇高+后悔，第5-6行异能/污秽，第7行碎片。
export const STASH_GRID = [
  ['transmute','alteration','augment','regal','alchemy','chaos','exalt','divine','annul','scour'],
  ['blessed','chance','binding','vaal','ancient','mirror','fracture','sacred','veiled-chaos','veiled-exalt'],
  ['whetstone','armourer','bauble','gemcutter','jeweller','fusing','chromatic','chisel','horizon','harbinger'],
  ['shaper','elder','crusader','redeemer','hunter','warlord','awakener','dominance','regret','eldritch-chaos'],
  ['eldritch-exalt','eldritch-annul','conflict','lesser-ember','lesser-ichor','greater-ember','greater-ichor','grand-ember','grand-ichor','exceptional-ember'],
  ['exceptional-ichor','tainted-chaos','tainted-exalt','tainted-whetstone','tainted-armourer','tainted-jeweller','tainted-fusing','tainted-chromatic','tainted-teardrop','tainted-mythic'],
  ['transmute-shard','alteration-shard','alchemy-shard','chaos-shard','regal-shard','vaal-shard','annul-shard','exalt-shard','fracture-shard','mirror-shard'],
];

// 贵重/不可逆清单（用户拍板）：单击先确认；Shift 连用整组只确认一次。
export const PRECIOUS_CURRENCIES = [
  'exalt', 'divine', 'annul', 'vaal', 'mirror',
  'fracture', 'ancient', 'awakener', 'dominance',
];
// 实际走确认弹窗的集合：贵重清单 + 既有确认的污秽神话石（保持原行为）。
export const CONFIRM_CURRENCIES = [...PRECIOUS_CURRENCIES, 'tainted-mythic'];

export function allStageCurrencyIds() {
  return STASH_GRID.flat();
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

// 舞台骨架：装备卡居中在上，通货仓库页网格在下。地图加工保留同一格位，
// 不能加工地图的格子留空占位，肌肉记忆不乱。renderOrb(id) 由 app 层提供格位按钮。
export function craftStageView({
  isMap = false, centerHtml, renderOrb, repeatHtml = '', resultHtml = '',
  mapCurrencyIds = [],
}) {
  const cells = STASH_GRID.flat().map(id =>
    (!isMap || mapCurrencyIds.includes(id))
      ? renderOrb(id)
      : '<span class="craft-cell-empty" aria-hidden="true"></span>').join('');
  return `<section class="panel craft-stage${isMap ? ' craft-stage-map' : ''}" aria-label="${isMap ? '地图加工舞台' : '铸造舞台'}">
    <div class="craft-stage-center" data-drop="craft-stage">${centerHtml}</div>
    <div class="craft-stash-grid" role="group" aria-label="通货仓库页">${cells}</div>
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
