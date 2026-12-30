// Gem warehouse, merged into the stash page's skill tab (2026-12-30:
// the standalone skill page is deleted). The paper doll with interactive
// sockets is the inventory page's left column in skill mode; this module
// renders the warehouse grouped by skill (one tile per definition, count
// badge), sorted by color (red, green, blue, white) then requirement
// level. The skill catalog is deleted; the tab keeps only the warehouse.
// Clicking a warehouse tile
// (one copy or several) opens the 2×3 picker floating over the warehouse
// list (absolute, inside the warehouse column only) — it covers warehouse
// tiles, never the paper-doll sockets, and does not push the list down.
// Gems can be clicked through (pick socket / pick gem) or dragged with
// pointer events: warehouse or picker cell onto a socket to socket it,
// socketed gem onto the warehouse or panel blank to unsocket it.
import {SLOTS} from '../core/data.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {GEM_DEFINITIONS, gemInstance, gemInventory, gemLevelCap} from '../skills/gem-instances.mjs';
import {equippedGemGroups, equipmentSlotOrder, supportedActiveGems} from '../skills/gem-loadout.mjs';
import {canSupport, pobGemDisplayName} from '../skills/skill-data.mjs';
import {GEM_LEVEL_DATA} from '../data/gem-level-data.mjs';
import {gemIcon} from './poe-icon.mjs';
import {gemDisplayModel,gemTagZh,requirementMetaHtml,gemXpBarHtml} from './gem-display.mjs';
import {gemRequirementReason} from '../skills/gem-levels.mjs';
import {gemXpForLevel} from '../core/systems.mjs';
import {gemColorName, gemDisplayName as displayName, gemDiscHtml, SOCKET_COLOR_CLASS as colorClass} from './socket-board.mjs';
import {equipmentPaperDollHtml} from './paper-doll.mjs';
import {escHtml as escapeHtml} from '../core/util.mjs';


const slotNames = new Map(SLOTS.map(slot => [slot.id, slot.name]));
const colorRank = {'红': 0, '绿': 1, '蓝': 2, '白': 3};
// Socket positions follow the item footprint (see socket-board.mjs):
// 1-wide items stack vertically, 2-wide items snake in two columns.

let selectedSocket = null;
let focusedGemId = null;
let pickerDefinitionId = null;
let pickerPage = 0;
// 选择等级面板固定 2 行 × 3 列 = 6 个格子；仓库同技能上限 6 颗，超上限的拷贝翻页仍可看全。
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
    const sameSocket = source.from === 'socket' && source.index === target.index
      && (source.itemId && target.itemId
        ? source.itemId === target.itemId
        : source.slot === target.slot);
    if (sameSocket) return {kind: 'cancel'};
    return {kind: 'socket', slot: target.slot, itemId: target.itemId, index: target.index, instanceId: source.instanceId};
  }
  if (target.type === 'warehouse' || target.type === 'blank') {
    if (source.from === 'socket') {
      return {kind: 'unsocket', slot: source.slot, itemId: source.itemId, index: source.index, instanceId: source.instanceId};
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

// Character level required to use this copy: the requirement row for the
// gem's own level, falling back to the definition's base requirement.

function baseRequirementLevel(definitionId) {
  const rows = GEM_LEVEL_DATA[definitionId]?.requirements;
  if (Array.isArray(rows) && Number.isFinite(rows[0])) return rows[0];
  return GEM_DEFINITIONS[definitionId]?.unlockLevel ?? 1;
}

const gemTitle = (instance, definition) =>
  `${displayName(instance, definition)} 等级${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}`;
// Full PoE-style card for one owned instance (warehouse/picker/socket),
// shown by the shared custom hover system — never a native title, so the
// two never stack. Covers definitions outside the catalogue lists too,
// at the instance's own level/quality.
export function gemInstanceTip(state, instanceId, icon = () => '', stats) {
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
  const meta = requirementMetaHtml(model, {level: state.level, strength: stats?.strength, dexterity: stats?.dexterity, intelligence: stats?.intelligence}, escapeHtml);
  const layoutEntry = stats?.gemLayout?.instances?.find(entry => entry.instanceId === instanceId);
  const persistent = stats?.persistentSkillStatus?.[instanceId];
  const pauseReason = layoutEntry?.status === 'inactive' ? layoutEntry.reason
    : persistent && !persistent.active ? persistent.pauseReason : '';
  const cap = gemLevelCap(instance.definitionId) ?? 20;
  const nextReason = !pauseReason && instance.level < cap
    && instance.xp >= gemXpForLevel(instance.level)
    ? gemRequirementReason(state, instance.definitionId, stats, instance.level + 1) : '';
  const status = pauseReason ? `<div class="gem-card-note gem-card-pause">已暂停：${escapeHtml(pauseReason)}</div>`
    : nextReason ? `<div class="gem-card-note gem-card-pause">暂缓升级：${escapeHtml(nextReason)}</div>` : '';
  return `<div class="gem-card">
    <div class="hover-name">${gemIcon(instance.definitionId)||icon(definition?.icon || 'gem')}${escapeHtml(name)}<span class="gem-card-level">等级${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}</span></div>
    <div class="gem-chips">${chips}</div>
    ${meta}
    ${model?.description ? `<p class="gem-effect">${escapeHtml(model.description)}</p>` : ''}
    ${model?.statLines.length ? `<p class="gem-effect">${model.statLines.map(escapeHtml).join('<br>')}</p>` : ''}
    ${model?.qualityLines.length ? `<div class="gem-card-note">${model.qualityLines.map(escapeHtml).join('<br>')}</div>` : ''}
    ${status}
    ${gemXpBarHtml(instance, cap)}
  </div>`;
}

function detailBar(state, equippedGroups) {
  if (selectedSocket) {
    const item = state.equipment?.[selectedSocket.slot];
    const color = item?.sockets?.colors?.[selectedSocket.index];
    return `<div class="gem-detail-bar">${escapeHtml(slotNames.get(selectedSocket.slot) ?? selectedSocket.slot)} · 第 ${selectedSocket.index + 1} 孔 · ${escapeHtml(color ?? '')}孔</div>`;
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
    return `<div class="gem-detail-bar"><strong>${escapeHtml(displayName(instance, definition))}</strong> Lv.${instance.level}${instance.quality?` · 品质 ${instance.quality}%`:''}${roles ? ` · ${roles}` : ''}${targets}</div>`;
  }
  return '';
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
  return `<button type="button" class="gem-inventory-instance gem-warehouse-tile gem-tile-${colorClass[color]}${focusedGemId === top.id || expanded ? ' selected' : ''}" data-instance-id="${escapeHtml(top.id)}" data-id="${escapeHtml(top.id)}" data-gem-tile="${escapeHtml(definitionId)}" data-drag-gem="${escapeHtml(top.id)}" data-gem-from="warehouse" data-action="gem-group" data-definition-id="${escapeHtml(definitionId)}" aria-expanded="${expanded}" aria-label="${escapeHtml(name)} ${levels}，${copies.length} 颗" data-gem-instance="${escapeHtml(top.id)}">
    ${gemDiscHtml(top, definition, {small:true})}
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
    return `<button type="button" class="gem-picker-cell${focusedGemId === instance.id ? ' selected' : ''}" data-instance-id="${escapeHtml(instance.id)}" data-drag-gem="${escapeHtml(instance.id)}" data-gem-from="warehouse" data-gem-tile="${escapeHtml(instance.definitionId)}" ${action} aria-label="${escapeHtml(gemTitle(instance, definition))}" data-gem-instance="${escapeHtml(instance.id)}">
      ${gemDiscHtml(instance, definition, {small:true})}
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
  // arrows appear only when more than 6 copies are held.
  return `<section class="gem-picker gem-picker-float" role="region" aria-label="选择${escapeHtml(name)}等级"><div class="gem-picker-grid">${cells.join('')}</div>${pager}</section>`;
}

export function gemSelectionState() {
  return {focusedGemId, selectedSocket};
}

// Interactive-socket paper doll for the inventory left column when the
// stash skill tab is active (same component as bag mode, skill mode).
export function gemDollView(state, {icon = null, revealedSlot = null} = {}) {
  const equipment = state?.equipment ?? {};
  for (const slot of equipmentSlotOrder) socketLayout(equipment[slot]);
  if (selectedSocket && !equipment[selectedSocket.slot]?.sockets?.colors?.[selectedSocket.index]) {
    selectedSocket = null;
  }
  return equipmentPaperDollHtml(state, {slots: SLOTS, icon, mode: 'skill',
    focusedGemId, selectedSocket, revealedSlot});
}

export function gemWarehouseView(state) {
  const equippedGroups = equippedGemGroups(state);
  const inventory = gemInventory(state);
  if (focusedGemId && !inventory.some(instance => instance.id === focusedGemId)) focusedGemId = null;
  const groups = groupWarehouseGems(inventory);
  const warehouseHtml = groups.length
    ? groups.map(renderWarehouseTile).join('')
    : '<p class="muted">空</p>';
  // #gem-loadout-panel scopes the blank-drop unsocket verdict to the
  // warehouse area only; dropping elsewhere in the panel does not unsocket.
  return `<section class="gem-inventory skilllayout-warehouse" id="gem-loadout-panel" data-drop="gem-warehouse" aria-label="未装配技能石仓库">
      <h3>技能仓库 · ${inventory.length}</h3>
      ${detailBar(state, equippedGroups)}
      ${renderPicker(state, groups)}
      <div class="gem-inventory-list">${warehouseHtml}</div>
    </section>`;
}
