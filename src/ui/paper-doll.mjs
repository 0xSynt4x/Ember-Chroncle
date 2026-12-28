// Shared paper doll: the equipment (bag) page and the skill page render
// the exact same 12x6 slot layout through this component — only the slot
// contents differ (bag: drag/hover item or filter button; skill: item art
// with the interactive socket board overlaid). Slot positions live in
// styles.css (.slot-weapon etc.), so both pages always line up.
// renderSlot({id, name}) returns the slot's inner HTML, or
// {inner, className, attrs} to add slot classes/attributes.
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
