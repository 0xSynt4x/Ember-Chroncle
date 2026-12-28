// Read-only socket board for equipment hover/detail cards: socket
// colours, gold link bars and socketed gems drawn graphically (same
// classes as the skill page paper doll), no socket-count text.
import {GEM_DEFINITIONS, gemInstance} from '../skills/gem-instances.mjs';
import {pobGemDisplayName} from '../skills/skill-data.mjs';
import {itemSize} from '../items/grid-layout.mjs';
import {gemIcon} from './poe-icon.mjs';

const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[character]));
const colorClass = {'红': 'red', '绿': 'green', '蓝': 'blue', '白': 'white'};
// Socket positions follow the item footprint, PoE-style: a 1-wide item
// (dagger/wand 1x3, thrusting sword 1x4) stacks its sockets in one
// vertical column; a 2-wide item uses two columns in snake order
// (2x2 up to 4, 2x3/2x4 up to 6). Link bars connect consecutive
// positions, so they follow the same layout.
export function socketPositions(item, count) {
  const {w} = itemSize(item);
  const cols = Math.max(1, Math.min(w, count));
  return Array.from({length: count}, (_, index) => {
    const row = Math.floor(index / cols);
    const inRow = index % cols;
    return [row % 2 ? cols - 1 - inRow : inRow, row];
  });
}

function gemColorName(definition) {
  const colors = definition?.attributeColors ?? [];
  if (colors.includes('red')) return '红';
  if (colors.includes('green')) return '绿';
  if (colors.includes('blue')) return '蓝';
  return '白';
}

function gemName(instance, definition) {
  if (!definition) return `未知宝石（${instance.definitionId}）`;
  const support = definition.category === 'support'
    || (definition.roles ?? []).includes('support');
  return pobGemDisplayName(instance.definitionId, support ? 'support' : 'active')
    .replace(/^PoB [^·]+· /, '');
}

export function socketBoardHtml(state, item) {
  const layout = item?.sockets;
  if (!layout?.colors?.length) return '';
  const positions = socketPositions(item, layout.colors.length);
  const bars = [];
  for (const group of layout.linkGroups ?? []) {
    for (let i = 0; i + 1 < group.length; i++) {
      const [x1, y1] = positions[group[i]] ?? [0, 0];
      const [x2, y2] = positions[group[i + 1]] ?? [0, 0];
      bars.push(`<span class="gem-link-bar ${y1 === y2 ? 'gem-link-h' : 'gem-link-v'}" style="--x:${Math.min(x1, x2)};--y:${Math.min(y1, y2)}" aria-hidden="true"></span>`);
    }
  }
  const sockets = layout.colors.map((color, index) => {
    const instanceId = layout.gemIds?.[index];
    const instance = instanceId ? gemInstance(state, instanceId) : null;
    const definition = instance ? GEM_DEFINITIONS[instance.definitionId] : null;
    const [x, y] = positions[index];
    const cls = `gem-socket gem-socket-${colorClass[color] ?? 'white'} ${instance ? 'filled' : 'empty'}`;
    const disc = instance
      ? `<span class="gem-disc gem-disc-${colorClass[gemColorName(definition)]}${definition?.category === 'support' ? ' gem-disc-support' : ''}" aria-hidden="true"><span class="gem-disc-face">${gemIcon(instance.definitionId)||escapeHtml(gemName(instance, definition).slice(0, 1))}</span><span class="gem-disc-level">${instance.level}</span></span>`
      : '';
    return `<span class="${cls}" style="--x:${x};--y:${y}" data-color="${escapeHtml(color)}">${disc}</span>`;
  }).join('');
  const rows = Math.max(...positions.map(([, y]) => y)) + 1;
  const cols = Math.max(...positions.map(([x]) => x)) + 1;
  // Overlay fit: socket diameter as a share of the cell width (cqw),
  // bounded by board width and item height so a 1-wide column is not
  // squeezed by the two-column assumption.
  const {w, h} = itemSize(item);
  const fit = Math.floor(Math.min(92 / cols, 92 * h / (w * rows)));
  const names = layout.colors.map((color, index) => {
    const instanceId = layout.gemIds?.[index];
    const instance = instanceId ? gemInstance(state, instanceId) : null;
    return instance ? `${gemName(instance, GEM_DEFINITIONS[instance.definitionId])} 等级${instance.level}` : `${color}孔`;
  });
  return `<div class="gem-board socket-board-hover" style="--rows:${rows};--cols:${cols};--sockfit:${fit}" role="img" aria-label="插槽：${escapeHtml(names.join('、'))}">${bars.join('')}${sockets}</div>`;
}
