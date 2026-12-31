// Shared paper doll: bag page (incl. stash skill tab) and craft page (its left
// column is the same wardrobe) all render the exact same 12x6 slot
// layout and slot cells through equipmentPaperDollHtml — only the mode
// differs (bag/craft: drag/hover item with hover socket overlay, empty
// slot filters the bag; skill: item art with the interactive socket
// board overlaid). Socket drawing itself lives in socket-board.mjs.
// Slot positions live in styles.css (.slot-weapon etc.).
import {gearArt, slotIconName} from './gear-art.mjs';
import {socketBoardHtml, socketOverlayHtml} from './socket-board.mjs';
import {escHtml as escapeHtml} from '../core/util.mjs';


// Low-level layout: renderSlot({id, name}) returns inner HTML or
// {inner, className, attrs}.
export function paperDollHtml(slots, renderSlot, {className = '', label = '装备'} = {}) {
  const cells = slots.map(slot => {
    const rendered = renderSlot(slot) || '';
    const inner = typeof rendered === 'string' ? rendered : rendered.inner || '';
    const extraClass = typeof rendered === 'string' ? '' : rendered.className || '';
    const attrs = typeof rendered === 'string' ? '' : rendered.attrs || '';
    return `<div class="doll-slot slot-${slot.id}${extraClass ? ` ${extraClass}` : ''}"${attrs ? ` ${attrs}` : ''}>${inner}</div>`;
  }).join('');
  return `<div class="paper-doll${className ? ` ${className}` : ''}" aria-label="${label}">${cells}</div>`;
}

// The one equipment picture: natural-size art + hover socket overlay.
// Every surface that shows a piece of gear (doll, grid, shop sell
// window, league target slot, recent loot, loot card) renders this, so
// sockets and fallback art can never differ by page.
export const equipmentArtHtml = (state, item) =>
  `${gearArt(item)}${socketOverlayHtml(state, item)}`;

// One equipment cell: the shared picture inside a rarity-bordered
// button. Used by the bag/craft doll, bag/stash grid cells, the craft
// centre slot and recent loot.
export function equipmentItemCellHtml(state, item, {
  esc = escapeHtml, className = 'doll-item', suffixClass = '', attrs = '', ariaLabel = '', extra = '',
} = {}) {
  return `<button type="button" class="${className} ${escapeHtml(item.rarity ?? 'normal')}${suffixClass ? ` ${suffixClass}` : ''}" ${attrs} aria-label="${esc(ariaLabel)}">${equipmentArtHtml(state, item)}${extra}</button>`;
}

export function equipmentPaperDollHtml(state, {
  slots, esc = escapeHtml, icon = null, slotIcon = slotIconName,
  mode = 'bag', selectedSlot = null, focusedGemId = null, selectedSocket = null, revealedSlot = null,
  itemLabel = item => item?.name ?? '已装备物品',
} = {}) {
  const skill = mode === 'skill';
  return paperDollHtml(slots, ({id, name}) => {
    const item = state.equipment?.[id] ?? null;
    if (!item) {
      const glyph = icon ? icon(slotIcon(id)) : '';
      return skill
        ? {
          // Empty slot: no text tip (定版) — the glyph + aria label only.
          inner: `<span class="doll-empty" aria-hidden="true">${glyph}</span>`,
          className: 'gem-doll-slot',
          attrs: `data-equipment-slot="${escapeHtml(id)}" data-drop="equip" data-slot="${escapeHtml(id)}" role="img" aria-label="${esc(`${name} · 未装备`)}"`,
        }
        : {
          inner: `<button type="button" class="doll-empty" data-action="bag-slot" data-id="${escapeHtml(id)}" aria-pressed="${selectedSlot === id}" aria-label="筛选${esc(name)}，空位">${glyph}</button>`,
          className: selectedSlot === id ? 'selected' : '',
          attrs: `data-drop="equip" data-slot="${escapeHtml(id)}"`,
        };
    }
    if (skill) {
      const board = socketBoardHtml(state, item, {
        mode: 'interactive', slot: id, slotName: name, selectedSocket, focusedGemId,
      });
      // Same hover contract as bag/craft: hovering the equipment shows
      // the equipment card (data-hover-item), hovering a socketed gem
      // button inside swaps to the gem card, an empty socket counts as
      // equipment. No text tip on the slot — it would shadow both.
      // Keyboard: the cell itself is focusable (tabindex 0, like the
      // bag/craft doll buttons) so focus shows the equipment card and
      // focus-within reveals the board; socket buttons are next stops.
      // Touch: tapping the equipment toggles .sockets-revealed (app.mjs
      // keeps revealedSlot across renders) so the board is reachable
      // without hover and gems can be socketed/unsocketed by tap.
      return {
        inner: `<div class="doll-item ${escapeHtml(item.rarity ?? 'normal')} gem-doll-item${revealedSlot === id ? ' sockets-revealed' : ''}" data-drag-id="${esc(item.id)}" data-hover-item data-id="${esc(item.id)}" data-skill-slot="${escapeHtml(id)}" tabindex="0" role="group" aria-label="已装备${esc(name)}，${esc(itemLabel(item))}"><span class="gem-doll-art" aria-hidden="true">${gearArt({...item, slot: id})}</span>${board}</div>`,
        className: 'gem-doll-slot',
        attrs: `data-equipment-slot="${escapeHtml(id)}" data-drop="equip" data-slot="${escapeHtml(id)}"`,
      };
    }
    return {
      inner: equipmentItemCellHtml(state, item, {
        esc,
        attrs: `data-drag-id="${esc(item.id)}" data-hover-item data-id="${esc(item.id)}"`,
        ariaLabel: `已装备${name}，${itemLabel(item)}`,
      }),
      className: selectedSlot === id ? 'selected' : '',
      attrs: `data-drop="equip" data-slot="${escapeHtml(id)}"`,
    };
  }, skill
    ? {className: 'gem-paper-doll', label: '装备插槽'}
    : {label: '装备'});
}
