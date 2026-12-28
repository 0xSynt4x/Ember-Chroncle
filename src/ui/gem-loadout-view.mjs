// Skill socket page: left is the character paper doll (same slot layout as
// the equipment page) with each item's sockets overlaid in the classic
// two-column snake layout and gold link bars; right is the gem warehouse,
// grouped by skill (one tile per definition, count badge), sorted by color
// (red, green, blue, white) then requirement level. Clicking a skill tile
// (one copy or several) opens the 2×3 picker floating over the warehouse
// list (absolute, inside the warehouse column only) — it covers warehouse
// tiles, never the paper-doll sockets, and does not push the list down.
// Gems can be clicked through (pick socket / pick gem) or dragged with
// pointer events: warehouse or picker cell onto a socket to socket it,
// socketed gem onto the warehouse or panel blank to unsocket it.
import {SLOTS} from '../core/data.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {GEM_DEFINITIONS, gemInstance, gemInventory} from '../skills/gem-instances.mjs';
import {equippedGemGroups, equipmentSlotOrder, supportedActiveGems} from '../skills/gem-loadout.mjs';
import {canSupport, pobGemDisplayName} from '../skills/skill-data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {gearArt} from './gear-art.mjs';
import {gemDisplayModel,gemTagZh,requirementLine,requirementLineHtml} from './gem-display.mjs';
import {socketPositions} from './socket-board.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const slotNames = new Map(SLOTS.map(slot => [slot.id, slot.name]));
const colorClass = {'红': 'red', '绿': 'green', '蓝': 'blue', '白': 'white'};
const colorRank = {'红': 0, '绿': 1, '蓝': 2, '白': 3};
// Socket positions follow the item footprint (see socket-board.mjs):
// 1-wide items stack vertically, 2-wide items snake in two columns.

let selectedSocket = null;
let focusedGemId = null;
let pickerDefinitionId = null;
let pickerPage = 0;
// 选择等级面板固定 2 行 × 3 列 = 6 个格子；仓库同技能上限 6 颗，旧存档超 6 颗时翻页仍可看全。
export const GEM_PICKER_COLS = 3;
export const GEM_PICKER_ROWS = 2;
export const GEM_PICKER_CELLS = GEM_PICKER_COLS * GEM_PICKER_ROWS;

export function pickGemSocket(slot, index) {
  selectedSocket = selectedSocket?.slot === slot && selectedSocket?.index === index
    ? null : {slot, index};
  return selectedSocket;
}
export function clearGemSocketSelection() { selectedSocket = null; }
// 先点仓库宝石 = 选中待装入，再点左侧空孔直接装入；再点同一颗取消。
export function focusGem(instanceId) {
  focusedGemId = instanceId && focusedGemId === instanceId ? null : instanceId;
}
export function openGemPicker(definitionId) { pickerDefinitionId = definitionId; pickerPage = 0; }
export function setGemPickerPage(page) { pickerPage = Math.max(0, page | 0); return pickerPage; }
export function closeGemPicker() { pickerDefinitionId = null; }
export function gemPickerOpen() { return pickerDefinitionId; }

// Drag-and-drop verdict, pure so it can be unit-tested without a DOM.
// source: {from:'warehouse'|'socket', instanceId, slot?, index?}
// target: {type:'socket', slot, index, occupiedBy?} | {type:'warehouse'}
//       | {type:'blank'} | {type:'outside'} | null
// Dropping on an occupied socket replaces/swaps via socketGemInstance.
export function resolveGemDrop(source, target) {
  if (!source?.instanceId || !target) return {kind: 'cancel'};
  if (target.type === 'socket') {
    if (source.from === 'socket' && source.slot === target.slot && source.index === target.index) {
      return {kind: 'cancel'};
    }
    return {kind: 'socket', slot: target.slot, index: target.index, instanceId: source.instanceId};
  }
  if (target.type === 'warehouse' || target.type === 'blank') {
    if (source.from === 'socket') {
      return {kind: 'unsocket', slot: source.slot, index: source.index, instanceId: source.instanceId};
    }
    return {kind: 'cancel'};
  }
  return {kind: 'cancel'};
}

function socketLayout(item) {
  if (!item?.sockets) return null;
  const layout = item.sockets;
  if (!Array.isArray(layout.colors)) {
    throw new TypeError('装备插槽布局必须使用 colors、gemIds 和 linkGroups。');
  }
  validateSocketLayout(layout, layout.colors.length);
  return layout;
}

function gemRoles(definition) {
  const declared = new Set(Array.isArray(definition?.roles) ? definition.roles : []);
  const roles = [];
  if (declared.has('active') || definition?.category === 'active') roles.push('主动');
  if (declared.has('persistent') || definition?.category === 'persistent') roles.push('持续');
  if (declared.has('support') || definition?.category === 'support' || definition?.category === 'support-hybrid') {
    roles.push('辅助');
  }
  return roles;
}

function gemColorName(definition) {
  const colors = definition?.attributeColors ?? [];
  if (colors.includes('red')) return '红';
  if (colors.includes('green')) return '绿';
  if (colors.includes('blue')) return '蓝';
  const tags = definition?.tags ?? [];
  if (tags.includes('strength')) return '红';
  if (tags.includes('dexterity')) return '绿';
  if (tags.includes('intelligence')) return '蓝';
  return '白';
}

// Character level required to use this copy: the requirement row for the
// gem's own level, falling back to the definition's base requirement.
export function gemRequirementLevel(instance) {
  const rows = GEM_LEVEL_DATA[instance.definitionId]?.requirements;
  const atLevel = Array.isArray(rows) ? rows[instance.level - 1] : undefined;
  if (Number.isFinite(atLevel)) return atLevel;
  const definition = GEM_DEFINITIONS[instance.definitionId];
  return definition?.unlockLevel ?? rows?.[0] ?? 1;
}

function baseRequirementLevel(definitionId) {
  const rows = GEM_LEVEL_DATA[definitionId]?.requirements;
  if (Array.isArray(rows) && Number.isFinite(rows[0])) return rows[0];
  return GEM_DEFINITIONS[definitionId]?.unlockLevel ?? 1;
}

const displayName = (instance, definition) => definition ? pobGemDisplayName(instance.definitionId, gemRoles(definition).includes('辅助') ? 'support' : 'active').replace(/^PoB [^·]+· /, '') : `未知宝石（${instance.definitionId}）`;
const gemTitle = (instance, definition) =>
  `${displayName(instance, definition)} 等级${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}`;
// Full PoE-style card for one owned instance (warehouse/picker/socket),
// shown by the shared custom hover system — never a native title, so the
// two never stack. Covers definitions outside the catalogue lists too,
// at the instance's own level/quality.
export function gemInstanceTip(state, instanceId, icon = () => '', note = '', stats) {
  const instance = gemInstance(state, instanceId);
  if (!instance) return '';
  const definition = GEM_DEFINITIONS[instance.definitionId];
  const name = displayName(instance, definition);
  const model = gemDisplayModel(instance.definitionId, {
    level: instance.level, quality: instance.quality,
    name, description: definition?.description, tags: definition?.tags,
  });
  const chips = (model?.tags?.length ? model.tags : ['通用'])
    .map(tag => `<span class="gem-chip">${escapeHtml(gemTagZh(tag))}</span>`).join('');
  const meta = model ? [requirementLineHtml(model.requirements, {level: state.level, strength: stats?.strength, dexterity: stats?.dexterity, intelligence: stats?.intelligence}), ...model.metaLines.map(escapeHtml)].join(' · ') : '';
  return `<div class="gem-card">
    <div class="hover-name">${icon(definition?.icon || 'gem')}${escapeHtml(name)}<span class="gem-card-level">等级${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta ? `<div class="gem-card-note">${meta}</div>` : ''}
    ${model?.description ? `<p class="gem-effect">${escapeHtml(model.description)}</p>` : ''}
    ${model?.statLines.length ? `<p class="gem-effect">${model.statLines.map(escapeHtml).join('<br>')}</p>` : ''}
    ${model?.qualityLines.length ? `<div class="gem-card-note">${model.qualityLines.map(escapeHtml).join('<br>')}</div>` : ''}
    ${note ? `<div class="gem-card-status">${escapeHtml(note)}</div>` : ''}
  </div>`;
}

function renderGemDisc(instance, definition, small = false) {
  const color = colorClass[gemColorName(definition)] ?? 'white';
  const support = gemRoles(definition).includes('辅助');
  return `<span class="gem-disc gem-disc-${color}${support ? ' gem-disc-support' : ''}${small ? ' gem-disc-small' : ''}" aria-hidden="true"><span class="gem-disc-face">${escapeHtml(displayName(instance, definition).slice(0, 1))}</span><span class="gem-disc-level">${instance.level}</span></span>`;
}

function linkBars(layout, positions) {
  const bars = [];
  for (const group of layout.linkGroups) {
    for (let i = 0; i + 1 < group.length; i++) {
      const [x1, y1] = positions[group[i]] ?? [0, 0];
      const [x2, y2] = positions[group[i + 1]] ?? [0, 0];
      const horizontal = y1 === y2;
      bars.push(`<span class="gem-link-bar ${horizontal ? 'gem-link-h' : 'gem-link-v'}" style="--x:${Math.min(x1, x2)};--y:${Math.min(y1, y2)}" aria-hidden="true"></span>`);
    }
  }
  return bars.join('');
}

function renderSocket(state, item, slot, index, color, positions) {
  const instanceId = item.sockets.gemIds[index];
  const instance = instanceId === null ? null : gemInstance(state, instanceId);
  const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
  const [x, y] = positions[index];
  const selected = selectedSocket?.slot === slot && selectedSocket?.index === index;
  const cls = `gem-socket gem-socket-${colorClass[color] ?? 'white'}${instance ? ' filled' : ' empty'}${selected ? ' selected' : ''}`;
  const style = `style="--x:${x};--y:${y}" data-slot="${escapeHtml(slot)}" data-index="${index}" data-color="${escapeHtml(color)}" data-drop="gem-socket" data-occupied-by="${instance ? escapeHtml(instance.id) : ''}"`;
  if (instance) {
    return `<button type="button" class="${cls}" ${style} data-action="gem-unsocket" data-id="${escapeHtml(instance.id)}" data-drag-gem="${escapeHtml(instance.id)}" data-gem-from="socket" data-gem-tile="${escapeHtml(instance.definitionId)}" data-gem-instance="${escapeHtml(instance.id)}" data-gem-note="点击卸下，或拖到仓库卸下" aria-label="卸下 ${escapeHtml(gemTitle(instance, definition))}">${renderGemDisc(instance, definition)}</button>`;
  }
  if (focusedGemId) {
    return `<button type="button" class="${cls}" ${style} data-action="gem-socket" data-id="${escapeHtml(focusedGemId)}" data-tip="${escapeHtml(color)}孔（点击装入已选技能）" aria-label="把已选技能装入${escapeHtml(slotNames.get(slot) ?? slot)}第 ${index + 1} 孔，${escapeHtml(color)}孔"></button>`;
  }
  return `<button type="button" class="${cls}" ${style} data-action="gem-pick-socket" data-tip="${escapeHtml(color)}孔（点击选择，再点仓库宝石装入）" aria-label="选择${escapeHtml(slotNames.get(slot) ?? slot)}第 ${index + 1} 孔，${escapeHtml(color)}孔" aria-pressed="${selected}"></button>`;
}

// One paper-doll cell: item art behind, socket board overlaid. Empty slots
// and socketless items show the slot name so the doll reads like the
// equipment page.
function renderDollSlot(state, slot) {
  const name = slotNames.get(slot) ?? slot;
  const item = state.equipment?.[slot] ?? null;
  const layout = socketLayout(item);
  const hasSockets = Boolean(layout?.colors.length);
  const linkCount = hasSockets ? Math.max(...layout.linkGroups.map(group => group.length)) : 0;
  const label = item ? `${name} · ${item.name ?? '已装备物品'}${linkCount > 1 ? ` · ${linkCount}连` : ''}` : `${name} · 未装备`;
  let inner;
  if (!item) {
    inner = `<span class="gem-doll-empty">${escapeHtml(name)}</span>`;
  } else if (!hasSockets) {
    inner = `<span class="gem-doll-art" aria-hidden="true">${gearArt({...item, slot})}</span><span class="gem-doll-nosocket">无插槽</span>`;
  } else {
    const positions = socketPositions(item, layout.colors.length);
    const rows = Math.max(...positions.map(([, y]) => y)) + 1;
    const cols = Math.max(...positions.map(([x]) => x)) + 1;
    const sockets = layout.colors.map((color, index) => renderSocket(state, item, slot, index, color, positions)).join('');
    inner = `<span class="gem-doll-art" aria-hidden="true">${gearArt({...item, slot})}</span>
      <div class="gem-board" style="--rows:${rows};--cols:${cols}" role="group" aria-label="${escapeHtml(name)}插槽">${linkBars(layout, positions)}${sockets}</div>
      ${linkCount > 1 ? `<em class="gem-doll-link">${linkCount}连</em>` : ''}`;
  }
  return `<div class="doll-slot slot-${escapeHtml(slot)} gem-doll-slot${item ? '' : ' gem-equipment-empty'}" data-equipment-slot="${escapeHtml(slot)}" data-tip="${escapeHtml(label)}">${inner}</div>`;
}

function detailLines(instance, definition) {
  const model = gemDisplayModel(instance.definitionId, {
    level: instance.level, quality: instance.quality,
    name: displayName(instance, definition),
    description: definition?.description, tags: definition?.tags,
  });
  if (!model) return '';
  const lines = [requirementLine(model.requirements), ...model.metaLines,
    model.description, ...model.statLines, ...model.qualityLines].filter(Boolean);
  return lines.length ? `<br>${lines.map(escapeHtml).join('<br>')}` : '';
}

function detailBar(state, equippedGroups) {
  if (selectedSocket) {
    const item = state.equipment?.[selectedSocket.slot];
    const color = item?.sockets?.colors?.[selectedSocket.index];
    return `<div class="gem-detail-bar">已选 ${escapeHtml(slotNames.get(selectedSocket.slot) ?? selectedSocket.slot)} 第 ${selectedSocket.index + 1} 孔（${escapeHtml(color ?? '')}孔）— 点击右侧仓库技能装入，再点孔位取消。</div>`;
  }
  const instance = focusedGemId ? gemInstance(state, focusedGemId) : null;
  if (instance) {
    const definition = GEM_DEFINITIONS[instance.definitionId];
    const roles = gemRoles(definition).join(' · ');
    let targets = '';
    if (gemRoles(definition).includes('辅助')) {
      const group = equippedGroups.find(entry => entry.members?.some(member => member.instance?.id === instance.id));
      if (group) {
        const names = supportedActiveGems(group, canSupport)
          .filter(link => link.supportInstanceId === instance.id && link.valid)
          .map(link => pobGemDisplayName(link.activeDefinitionId));
        targets = ` · 同组兼容：${names.length ? names.map(escapeHtml).join('、') : '无'}`;
      }
    }
    return `<div class="gem-detail-bar"><strong>${escapeHtml(displayName(instance, definition))}</strong> 等级${instance.level} · 品质 ${instance.quality}%${roles ? ` · ${roles}` : ''}${targets} — 已选技能，点左侧空孔装入，再点仓库里这颗取消。${detailLines(instance, definition)}</div>`;
  }
  return '<div class="gem-detail-bar muted">点仓库技能展开后点选装入，或直接把技能拖到孔上；已装宝石点一下或拖回仓库卸下。</div>';
}

// Group warehouse copies by skill; sort tiles by color, then requirement
// level, then name. Copies inside a group sort by level descending.
export function groupWarehouseGems(inventory) {
  const groups = new Map();
  for (const instance of inventory) {
    if (!groups.has(instance.definitionId)) groups.set(instance.definitionId, []);
    groups.get(instance.definitionId).push(instance);
  }
  const entries = [...groups.entries()].map(([definitionId, copies]) => {
    const definition = GEM_DEFINITIONS[definitionId];
    copies.sort((a, b) => b.level - a.level || b.quality - a.quality);
    return {
      definitionId,
      definition,
      copies,
      color: gemColorName(definition),
      requirement: baseRequirementLevel(definitionId),
      name: displayName(copies[0], definition),
    };
  });
  entries.sort((a, b) =>
    colorRank[a.color] - colorRank[b.color]
    || a.requirement - b.requirement
    || a.name.localeCompare(b.name, 'zh-CN'));
  return entries;
}

function renderWarehouseTile(group) {
  const {definitionId, definition, copies, color, requirement, name} = group;
  const top = copies[0];
  const levels = copies.length > 1
    ? `等级${copies[copies.length - 1].level}–${top.level}`
    : `等级${top.level}${top.quality ? ` · 品质 ${top.quality}%` : ''}`;
  // One copy or several: clicking opens the floating picker over the
  // warehouse list; dragging the tile drags the top copy straight out.
  // Tile shows only the gem icon (level badge on the disc) and the copy
  // count; name/requirements live in the hover tooltip.
  const expanded = pickerDefinitionId === definitionId;
  return `<button type="button" class="gem-inventory-instance gem-warehouse-tile gem-tile-${colorClass[color]}${focusedGemId === top.id || expanded ? ' selected' : ''}" data-instance-id="${escapeHtml(top.id)}" data-id="${escapeHtml(top.id)}" data-gem-tile="${escapeHtml(definitionId)}" data-drag-gem="${escapeHtml(top.id)}" data-gem-from="warehouse" data-action="gem-group" data-definition-id="${escapeHtml(definitionId)}" aria-expanded="${expanded}" aria-label="${escapeHtml(name)} ${levels}，${copies.length} 颗" data-gem-instance="${escapeHtml(top.id)}" data-gem-note="${copies.length} 颗，点击展开选择，或拖到孔上装入">
    ${renderGemDisc(top, definition, true)}
    ${copies.length > 1 ? `<span class="gem-count-badge" aria-label="${copies.length} 颗">×${copies.length}</span>` : ''}
  </button>`;
}

function renderPicker(state, groups) {
  if (!pickerDefinitionId) return '';
  const group = groups.find(entry => entry.definitionId === pickerDefinitionId);
  if (!group) { pickerDefinitionId = null; return ''; }
  const {definition, copies, name} = group;
  const pages = Math.max(1, Math.ceil(copies.length / GEM_PICKER_CELLS));
  pickerPage = Math.min(pickerPage, pages - 1);
  const pageCopies = copies.slice(pickerPage * GEM_PICKER_CELLS, (pickerPage + 1) * GEM_PICKER_CELLS);
  const cells = pageCopies.map(instance => {
    const action = selectedSocket
      ? `data-action="gem-socket" data-slot="${escapeHtml(selectedSocket.slot)}" data-index="${selectedSocket.index}" data-id="${escapeHtml(instance.id)}"`
      : `data-action="gem-focus" data-id="${escapeHtml(instance.id)}"`;
    // Cell shows only the gem icon with its level badge; quality and
    // requirement stay in the hover tooltip.
    return `<button type="button" class="gem-picker-cell${focusedGemId === instance.id ? ' selected' : ''}" data-instance-id="${escapeHtml(instance.id)}" data-drag-gem="${escapeHtml(instance.id)}" data-gem-from="warehouse" data-gem-tile="${escapeHtml(instance.definitionId)}" ${action} aria-label="${escapeHtml(gemTitle(instance, definition))}" data-gem-instance="${escapeHtml(instance.id)}" data-gem-note="点击选中或拖到孔上">
      ${renderGemDisc(instance, definition, true)}
    </button>`;
  });
  // 不足 6 颗也补空位，面板始终是 2×3 六格。
  while (cells.length < GEM_PICKER_CELLS) cells.push('<span class="gem-picker-cell empty" aria-hidden="true"></span>');
  const pager = pages > 1 ? `<footer class="gem-picker-pager">
      <button type="button" data-action="gem-picker-page" data-id="${pickerPage - 1}" ${pickerPage === 0 ? 'disabled' : ''} aria-label="上一页">‹</button>
      <button type="button" data-action="gem-picker-page" data-id="${pickerPage + 1}" ${pickerPage >= pages - 1 ? 'disabled' : ''} aria-label="下一页">›</button>
    </footer>` : '';
  // Floating over the warehouse list only (absolute inside .gem-inventory):
  // the list is not pushed down and the paper-doll sockets stay visible
  // and reachable for drag-and-drop while choosing.
  // Picker is just the 2x3 grid: no title, hint text or close button.
  // Close by clicking outside or clicking the same tile again; the pager
  // arrows appear only for legacy saves holding more than 6 copies.
  return `<section class="gem-picker gem-picker-float" role="region" aria-label="选择${escapeHtml(name)}等级"><div class="gem-picker-grid">${cells.join('')}</div>${pager}</section>`;
}

export function gemLoadoutView(state) {
  const equipment = state?.equipment ?? {};
  for (const slot of equipmentSlotOrder) socketLayout(equipment[slot]);
  if (selectedSocket && !equipment[selectedSocket.slot]?.sockets?.colors?.[selectedSocket.index]) {
    selectedSocket = null;
  }
  const equippedGroups = equippedGemGroups(state);
  const inventory = gemInventory(state);
  if (focusedGemId && !inventory.some(instance => instance.id === focusedGemId)) focusedGemId = null;
  const groups = groupWarehouseGems(inventory);
  const dollHtml = equipmentSlotOrder.map(slot => renderDollSlot(state, slot)).join('');
  const warehouseHtml = groups.length
    ? groups.map(renderWarehouseTile).join('')
    : '<p class="muted">仓库为空。</p>';

  return `<section class="guide gem-loadout-view" id="gem-loadout-panel" aria-label="技能石仓库与装备插槽">
    <h2>技能石</h2>
    <div class="gem-socket-layout">
      <div class="gem-doll-column">
        <div class="paper-doll gem-paper-doll" aria-label="装备插槽">${dollHtml}</div>
        ${detailBar(state, equippedGroups)}
      </div>
      <section class="gem-inventory" data-drop="gem-warehouse" aria-label="未装配技能石仓库">
        <h3>仓库 · ${inventory.length}</h3>
        ${renderPicker(state, groups)}
        <div class="gem-inventory-list">${warehouseHtml}</div>
      </section>
    </div>
  </section>`;
}
