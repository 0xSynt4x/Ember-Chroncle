// The one socket renderer for every page: bag/craft hover overlay,
// click-detail card and the stash skill tab's interactive board all draw
// through socketBoardHtml — same positions, link bars and gem discs,
// only the mode differs. Socket positions follow the item footprint,
// PoE-style: a 1-wide item (dagger/wand 1x3, thrusting sword 1x4)
// stacks its sockets in one vertical column; a 2-wide item uses two
// columns in snake order (2x2 up to 4, 2x3 up to 6). Link bars
// connect consecutive positions, so they follow the same layout.
import {GEM_DEFINITIONS, gemInstance} from '../skills/gem-instances.mjs';
import {pobGemDisplayName} from '../skills/skill-data.mjs';
import {itemSize} from '../items/grid-layout.mjs';
import {validateSocketLayout} from '../items/socket-layout.mjs';
import {gemIcon} from './poe-icon.mjs';
import {escHtml as escapeHtml} from '../core/util.mjs';

export const SOCKET_COLOR_CLASS = {'红': 'red', '绿': 'green', '蓝': 'blue', '白': 'white'};
const colorClass = SOCKET_COLOR_CLASS;

export function socketPositions(item, count) {
  const {w} = itemSize(item);
  const cols = Math.max(1, Math.min(w, count));
  return Array.from({length: count}, (_, index) => {
    const row = Math.floor(index / cols);
    const inRow = index % cols;
    return [row % 2 ? cols - 1 - inRow : inRow, row];
  });
}

export function gemColorName(definition) {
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

const isSupport = definition => definition?.category === 'support'
  || definition?.category === 'support-hybrid'
  || (definition?.roles ?? []).includes('support');

export function gemDisplayName(instance, definition) {
  if (!definition) return `未知宝石（${instance.definitionId}）`;
  return pobGemDisplayName(instance.definitionId, isSupport(definition) ? 'support' : 'active')
    .replace(/^PoB [^·]+· /, '');
}

export const gemTitle = (instance, definition) =>
  `${gemDisplayName(instance, definition)} 等级${instance.level}${instance.quality ? ` · 品质 ${instance.quality}%` : ''}`;

// Gem disc: real icon when available, coloured disc + first character
// as fallback, level badge always. Shared by socket boards and the
// gem warehouse/picker tiles.
export function gemDiscHtml(instance, definition, {small = false} = {}) {
  const color = colorClass[gemColorName(definition)] ?? 'white';
  return `<span class="gem-disc gem-disc-${color}${isSupport(definition) ? ' gem-disc-support' : ''}${small ? ' gem-disc-small' : ''}" aria-hidden="true"><span class="gem-disc-face">${gemIcon(instance.definitionId) || escapeHtml(gemDisplayName(instance, definition).slice(0, 1))}</span><span class="gem-disc-level">${instance.level}</span></span>`;
}

function linkBarsHtml(layout, positions) {
  const bars = [];
  for (const group of layout.linkGroups ?? []) {
    for (let i = 0; i + 1 < group.length; i++) {
      // Never draw a phantom bar for an endpoint with no socket
      // position: a bar without both rings reads as an extra
      // floating yellow bar (2026-12-31 user report).
      if (!positions[group[i]] || !positions[group[i + 1]]) continue;
      const [x1, y1] = positions[group[i]];
      const [x2, y2] = positions[group[i + 1]];
      bars.push(`<span class="gem-link-bar ${y1 === y2 ? 'gem-link-h' : 'gem-link-v'}" style="--x:${Math.min(x1, x2)};--y:${Math.min(y1, y2)}" aria-hidden="true"></span>`);
    }
  }
  return bars.join('');
}

// mode 'detail': read-only board for the click detail card.
// mode 'overlay': board inside the bag/craft hover overlay (aria-hidden
//   wrapper added by socketOverlayHtml); a filled socket is the nested
//   gem-card hover trigger, an empty socket is just equipment.
// mode 'interactive': stash skill tab buttons (socket / unsocket / pick,
//   drag source/target) — needs slot, slotName, selectedSocket,
//   focusedGemId.
export function socketBoardHtml(state, item, {
  mode = 'detail', slot = '', slotName = '', selectedSocket = null, focusedGemId = null,
} = {}) {
  const layout = item?.sockets;
  if (!layout?.colors?.length) return '';
  validateSocketLayout(layout, layout.colors.length);
  const positions = socketPositions(item, layout.colors.length);
  // Duplicate instance reference in one layout (corrupt/legacy save):
  // only the first socket renders as filled. Later duplicates render
  // as a visible orphan placeholder that can be clicked to clear that
  // socket's reference — otherwise every duplicate carries the same
  // data-drag-gem and picking that gem up hides all of them at once
  // via .gem-socket.drag-source (2026-12-31 user screenshot: link
  // bars + empty red socket visible, three filled sockets gone).
  const seenInstances = new Set();
  const sockets = layout.colors.map((color, index) => {
    const instanceId = layout.gemIds?.[index];
    const duplicate = Boolean(instanceId) && seenInstances.has(instanceId);
    if (instanceId) seenInstances.add(instanceId);
    const instance = instanceId && !duplicate ? gemInstance(state, instanceId) : null;
    const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
    const [x, y] = positions[index];
    const selected = mode === 'interactive'
      && selectedSocket?.slot === slot && selectedSocket?.index === index;
    // Orphan reference: gemIds holds an id whose instance data is
    // gone everywhere. Show an unknown-gem placeholder (not an empty
    // socket) that can be clicked to clear the dead reference.
    const orphan = Boolean(instanceId) && !instance;
    const cls = `gem-socket gem-socket-${colorClass[color] ?? 'white'}${instance || orphan ? ' filled' : ' empty'}${orphan ? ' gem-socket-orphan' : ''}${selected ? ' selected' : ''}`;
    const disc = instance ? gemDiscHtml(instance, definition)
      : orphan ? '<span class="gem-disc gem-disc-white" aria-hidden="true"><span class="gem-disc-face">?</span></span>' : '';
    if (mode !== 'interactive') {
      // Overlay (bag/craft/shop doll, bag/stash grid cells, craft
      // centre): same socket interaction as the skill tab, PoE-style —
      // a filled socket is the nested gem-card hover trigger and a
      // click/drag source (click picks the gem up onto the cursor),
      // an empty socket is a drop target for a held gem and otherwise
      // counts as equipment for hover. The detail board stays
      // read-only (it lives inside a card already).
      const gemAttrs = mode === 'overlay'
        ? ` data-drop="gem-socket" data-item-id="${escapeHtml(item.id)}" data-index="${index}" data-occupied-by="${instance ? escapeHtml(instance.id) : ''}"`
          + (instance ? ` data-drag-gem="${escapeHtml(instance.id)}" data-gem-from="socket" data-gem-tile="${escapeHtml(instance.definitionId)}" data-gem-instance="${escapeHtml(instance.id)}"`
            : orphan ? ` data-action="gem-unsocket" data-orphan-gem="${escapeHtml(instanceId)}" data-gem-note="${duplicate ? '同一宝石被多个插槽重复引用，点击清除本孔重复引用' : '宝石数据已缺失，点击清除失效引用'}"` : '')
        : '';
      return `<span class="${cls}" style="--x:${x};--y:${y}" data-color="${escapeHtml(color)}"${gemAttrs}>${disc}</span>`;
    }
    const base = `style="--x:${x};--y:${y}" data-slot="${escapeHtml(slot)}" data-item-id="${escapeHtml(item.id)}" data-index="${index}" data-color="${escapeHtml(color)}" data-drop="gem-socket" data-occupied-by="${instance ? escapeHtml(instance.id) : ''}"`;
    if (instance) {
      return `<button type="button" class="${cls}" ${base} data-action="gem-unsocket" data-id="${escapeHtml(instance.id)}" data-drag-gem="${escapeHtml(instance.id)}" data-gem-from="socket" data-gem-tile="${escapeHtml(instance.definitionId)}" data-gem-instance="${escapeHtml(instance.id)}" aria-label="拿起 ${escapeHtml(gemTitle(instance, definition))}">${disc}</button>`;
    }
    if (orphan) {
      return `<button type="button" class="${cls}" ${base} data-action="gem-unsocket" data-orphan-gem="${escapeHtml(instanceId)}" data-gem-note="${duplicate ? '同一宝石被多个插槽重复引用，点击清除本孔重复引用' : '宝石数据已缺失，点击清除失效引用'}" aria-label="${duplicate ? '清除重复的宝石引用' : '清除失效的宝石引用'}，空出${escapeHtml(slotName)}第 ${index + 1} 孔">${disc}</button>`;
    }
    if (focusedGemId) {
      // No text tip even with a gem selected: hovering the empty socket
      // is hovering the equipment, so the equipment card shows.
      return `<button type="button" class="${cls}" ${base} data-action="gem-socket" data-id="${escapeHtml(focusedGemId)}" aria-label="把已选技能装入${escapeHtml(slotName)}第 ${index + 1} 孔，${escapeHtml(color)}孔"></button>`;
    }
    // No text tip: hovering an empty socket is hovering the equipment,
    // so the equipment card shows (same as bag/craft overlay).
    return `<button type="button" class="${cls}" ${base} data-action="gem-pick-socket" aria-label="选择${escapeHtml(slotName)}第 ${index + 1} 孔，${escapeHtml(color)}孔" aria-pressed="${selected}"></button>`;
  }).join('');
  const rows = Math.max(...positions.map(([, y]) => y)) + 1;
  const cols = Math.max(...positions.map(([x]) => x)) + 1;
  // Fit the actual display cell, which may differ from itemSize (e.g.
  // a dagger in the doll's weapon slot or a staff on the craft bench).
  // Keep the inventory-cell pitch even for sparse socket layouts;
  // a single socket must not grow to fill a two-cell-wide item.
  const {w, h} = itemSize(item);
  const fit = 96 / Math.max(w, cols);
  const fitY = 96 / Math.max(h, rows);
  const style = `--rows:${rows};--cols:${cols};--sockfit:${fit};--sockfit-y:${fitY}`;
  if (mode === 'interactive') {
    return `<div class="gem-board socket-board-interactive" style="${style}" role="group" aria-label="${escapeHtml(slotName)}插槽">${linkBarsHtml(layout, positions)}${sockets}</div>`;
  }
  if (mode === 'overlay') {
    return `<div class="gem-board socket-board-hover" style="${style}">${linkBarsHtml(layout, positions)}${sockets}</div>`;
  }
  const names = layout.colors.map((color, index) => {
    const instanceId = layout.gemIds?.[index];
    const instance = instanceId ? gemInstance(state, instanceId) : null;
    return instance ? `${gemDisplayName(instance, GEM_DEFINITIONS[instance.definitionId])} 等级${instance.level}` : `${color}孔`;
  });
  return `<div class="gem-board socket-board-hover" style="${style}" role="img" aria-label="插槽：${escapeHtml(names.join('、'))}">${linkBarsHtml(layout, positions)}${sockets}</div>`;
}

// Hover overlay: sockets/links over the item icon while its cell is
// hovered/focused (or Alt/touch-revealed on the skill doll), hidden
// otherwise. Nested hover定版: equipment -> equipment card, socketed
// gem -> gem card, empty socket -> equipment card, no text tip ever
// shadows a card. aria-hidden wrapper: the filled socket is a pointer
// hover trigger only, not a separate screen-reader stop (the equipment
// cell label + card carry the information).
export function socketOverlayHtml(state, item) {
  const board = socketBoardHtml(state, item, {mode: 'overlay'});
  return board ? `<span class="socket-overlay" aria-hidden="true">${board}</span>` : '';
}
