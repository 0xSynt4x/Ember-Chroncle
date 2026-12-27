// 铸造通货页视图配置与纯函数：复刻 PoE 通货仓库页整页版式。
// 只管分组/确认清单/词缀变化比对，不碰铸造逻辑（可用与否由 app 层
// 用 currencyOperation/craftPreflight 算好后传进来渲染圆钮）。

// PoE 通货仓库页整页版式（用户 2026-12-28 澄清：做成通货页那样整页，
// 本游戏无精华/甲虫等其他仓库页，通货页就够）。复刻原版槽位形状与相对位置：
// 上部大槽放主洗练通货（原版大格），中部装备槽（原版物品槽位置醒目化），
// 下部小槽分区放品质/插槽/势力/异能/污秽/碎片（原版小格区）。
// 70 种全覆盖，位置永不流动，无其他仓库页页签。
export const STASH_LARGE = [
  ['transmute','alteration','augment','regal','alchemy','chaos'],
  ['exalt','divine','annul','scour','blessed','chance'],
  ['vaal','ancient','mirror','fracture','binding','sacred'],
];
export const STASH_SMALL = [
  ['whetstone','armourer','bauble','gemcutter','jeweller','fusing','chromatic','chisel','horizon','harbinger','regret','veiled-chaos','veiled-exalt'],
  ['shaper','elder','crusader','redeemer','hunter','warlord','awakener','dominance','eldritch-chaos','eldritch-exalt','eldritch-annul','conflict','lesser-ember'],
  ['lesser-ichor','greater-ember','greater-ichor','grand-ember','grand-ichor','exceptional-ember','exceptional-ichor','tainted-chaos','tainted-exalt','tainted-whetstone','tainted-armourer','tainted-jeweller','tainted-fusing'],
  ['tainted-chromatic','tainted-teardrop','tainted-mythic','transmute-shard','alteration-shard','alchemy-shard','chaos-shard','regal-shard','vaal-shard','annul-shard','exalt-shard','fracture-shard','mirror-shard'],
];
// 兼容旧引用：全部格位顺序表
export const STASH_GRID = [...STASH_LARGE, ...STASH_SMALL];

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

// 通货页骨架：上部大槽、中部装备槽、下部小槽分区，整页一框。
// 地图加工保留同一格位，不能加工地图的格子留空占位，肌肉记忆不乱。
export function craftStageView({
  isMap = false, centerHtml, renderOrb, repeatHtml = '', resultHtml = '',
  mapCurrencyIds = [],
}) {
  const cell = id => (!isMap || mapCurrencyIds.includes(id))
    ? renderOrb(id)
    : '<span class="craft-cell-empty" aria-hidden="true"></span>';
  const large = STASH_LARGE.flat().map(cell).join('');
  const small = STASH_SMALL.flat().map(cell).join('');
  return `<section class="panel craft-stage craft-stash-page${isMap ? ' craft-stage-map' : ''}" aria-label="${isMap ? '地图加工通货页' : '铸造通货页'}">
    <div class="craft-stash-large" role="group" aria-label="主通货">${large}</div>
    <div class="craft-stage-center" data-drop="craft-stage">${centerHtml}</div>
    <div class="craft-stash-small" role="group" aria-label="通货小槽">${small}</div>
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
