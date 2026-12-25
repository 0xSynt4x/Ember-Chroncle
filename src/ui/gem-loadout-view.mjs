// PoE1-style socket board: each item shows its sockets as colored rings in
// the classic two-column snake layout, gold link bars between linked
// sockets, and gem discs inside. Click an empty socket to select it, then
// click an inventory gem to socket it; click a socketed gem to remove it.
// Text lives in one detail bar instead of per-socket paragraphs.
import {SLOTS} from '../core/data.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {GEM_DEFINITIONS, gemInstance, gemInventory} from '../skills/gem-instances.mjs';
import {equippedGemGroups, equipmentSlotOrder, supportedActiveGems} from '../skills/gem-loadout.mjs';
import {canSupport, pobGemDisplayName} from '../skills/skill-data.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));

const slotNames = new Map(SLOTS.map(slot => [slot.id, slot.name]));
const colorClass = {'红': 'red', '绿': 'green', '蓝': 'blue', '白': 'white'};
// Classic PoE socket positions: two columns, snake order.
const positions = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 2], [1, 2]];

let selectedSocket = null;
let focusedGemId = null;

export function pickGemSocket(slot, index) {
  selectedSocket = selectedSocket?.slot === slot && selectedSocket?.index === index
    ? null : {slot, index};
  return selectedSocket;
}
export function clearGemSocketSelection() { selectedSocket = null; }
export function focusGem(instanceId) { focusedGemId = instanceId; }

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

const displayName = (instance, definition) => definition ? pobGemDisplayName(instance.definitionId, gemRoles(definition).includes('辅助') ? 'support' : 'active').replace(/^PoB [^·]+· /, '') : `未知宝石（${instance.definitionId}）`;
const gemTitle = (instance, definition) =>
  `${displayName(instance, definition)} Lv.${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}`;

function renderGemDisc(instance, definition, small = false) {
  const color = colorClass[gemColorName(definition)] ?? 'white';
  const support = gemRoles(definition).includes('辅助');
  return `<span class="gem-disc gem-disc-${color}${support ? ' gem-disc-support' : ''}${small ? ' gem-disc-small' : ''}" aria-hidden="true"><span class="gem-disc-face">${escapeHtml(displayName(instance, definition).slice(0, 1))}</span><span class="gem-disc-level">${instance.level}</span></span>`;
}

function linkBars(layout) {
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

function renderSocket(state, item, slot, index, color) {
  const instanceId = item.sockets.gemIds[index];
  const instance = instanceId === null ? null : gemInstance(state, instanceId);
  const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
  const [x, y] = positions[index] ?? [index % 2, Math.floor(index / 2)];
  const selected = selectedSocket?.slot === slot && selectedSocket?.index === index;
  const cls = `gem-socket gem-socket-${colorClass[color] ?? 'white'}${instance ? ' filled' : ' empty'}${selected ? ' selected' : ''}`;
  const style = `style="--x:${x};--y:${y}" data-slot="${escapeHtml(slot)}" data-index="${index}" data-color="${escapeHtml(color)}"`;
  if (instance) {
    return `<button type="button" class="${cls}" ${style} data-action="gem-unsocket" data-id="${escapeHtml(instance.id)}" data-gem-tile="${escapeHtml(instance.definitionId)}" title="${escapeHtml(gemTitle(instance, definition))}（点击卸下）" aria-label="卸下 ${escapeHtml(gemTitle(instance, definition))}">${renderGemDisc(instance, definition)}</button>`;
  }
  return `<button type="button" class="${cls}" ${style} data-action="gem-pick-socket" title="${escapeHtml(color)}孔（点击选择，再点仓库宝石装入）" aria-label="选择${escapeHtml(slotNames.get(slot) ?? slot)}第 ${index + 1} 孔，${escapeHtml(color)}孔" aria-pressed="${selected}"></button>`;
}

function renderEquipmentSlot(state, slot) {
  const name = slotNames.get(slot) ?? slot;
  const item = state.equipment?.[slot] ?? null;
  const layout = socketLayout(item);
  if (!layout || !layout.colors.length) {
    return `<article class="gem-equipment-slot gem-equipment-empty" data-equipment-slot="${escapeHtml(slot)}">
      <header><strong>${escapeHtml(name)}</strong><span>${escapeHtml(item?.name ?? '未装备')}</span></header>
    </article>`;
  }
  const rows = Math.max(...layout.colors.map((_, index) => positions[index]?.[1] ?? 0)) + 1;
  const sockets = layout.colors.map((color, index) => renderSocket(state, item, slot, index, color)).join('');
  const linkCount = Math.max(...layout.linkGroups.map(group => group.length));
  return `<article class="gem-equipment-slot" data-equipment-slot="${escapeHtml(slot)}">
    <header><strong>${escapeHtml(name)}</strong><span title="${escapeHtml(item.name ?? '')}">${escapeHtml(item.name ?? '已装备物品')}</span>${linkCount > 1 ? `<em>${linkCount}连</em>` : ''}</header>
    <div class="gem-board" style="--rows:${rows}" role="group" aria-label="${escapeHtml(name)}插槽">${linkBars(layout)}${sockets}</div>
  </article>`;
}

function detailBar(state, equippedGroups) {
  if (selectedSocket) {
    const item = state.equipment?.[selectedSocket.slot];
    const color = item?.sockets?.colors?.[selectedSocket.index];
    return `<div class="gem-detail-bar">已选 ${escapeHtml(slotNames.get(selectedSocket.slot) ?? selectedSocket.slot)} 第 ${selectedSocket.index + 1} 孔（${escapeHtml(color ?? '')}孔）— 点击下方仓库宝石装入，再点孔位取消。</div>`;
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
          .map(link => GEM_DEFINITIONS[link.activeDefinitionId]?.name ?? link.activeDefinitionId);
        targets = ` · 同组兼容：${names.length ? names.map(escapeHtml).join('、') : '无'}`;
      }
    }
    return `<div class="gem-detail-bar"><strong>${escapeHtml(displayName(instance, definition))}</strong> Lv.${instance.level} · 品质 ${instance.quality}%${roles ? ` · ${roles}` : ''}${targets}</div>`;
  }
  return '<div class="gem-detail-bar muted">点空孔选孔，点仓库宝石装入；点已装宝石卸下。</div>';
}

function renderInventoryGem(instance) {
  const definition = GEM_DEFINITIONS[instance.definitionId];
  const action = selectedSocket
    ? `data-action="gem-socket" data-slot="${escapeHtml(selectedSocket.slot)}" data-index="${selectedSocket.index}"`
    : 'data-action="gem-focus"';
  return `<button type="button" class="gem-inventory-instance" data-instance-id="${escapeHtml(instance.id)}" data-gem-tile="${escapeHtml(instance.definitionId)}" ${action} data-id="${escapeHtml(instance.id)}" title="${escapeHtml(gemTitle(instance, definition))}">
    ${renderGemDisc(instance, definition, true)}
    <span class="gem-inventory-name">${escapeHtml(displayName(instance, definition))}</span>
    <span class="gem-inventory-meta">Lv.${instance.level}${instance.quality ? ` · ${instance.quality}%` : ''}</span>
  </button>`;
}

export function gemLoadoutView(state) {
  const equipment = state?.equipment ?? {};
  for (const slot of equipmentSlotOrder) socketLayout(equipment[slot]);
  if (selectedSocket && !equipment[selectedSocket.slot]?.sockets?.colors?.[selectedSocket.index]) {
    selectedSocket = null;
  }
  const equippedGroups = equippedGemGroups(state);
  const inventory = gemInventory(state);
  const equipmentHtml = equipmentSlotOrder.map(slot => renderEquipmentSlot(state, slot)).join('');
  const inventoryHtml = inventory.length
    ? inventory.map(renderInventoryGem).join('')
    : '<p class="muted">仓库为空。</p>';

  return `<section class="guide gem-loadout-view" id="gem-loadout-panel" aria-label="技能石仓库与装备插槽">
    <h2>技能石</h2>
    <div class="gem-equipment-slots">${equipmentHtml}</div>
    ${detailBar(state, equippedGroups)}
    <section class="gem-inventory" aria-label="未装配技能石仓库">
      <h3>仓库 · ${inventory.length}</h3>
      <div class="gem-inventory-list">${inventoryHtml}</div>
    </section>
  </section>`;
}
