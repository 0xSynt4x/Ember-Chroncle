import {baseDefinition} from '../items/item-bases.mjs';
import {WEAPON_TYPES} from '../core/class-rules.mjs';
import {gearIconImg} from './poe-icon.mjs';

// Inline inventory miniatures. No SVG ids or paint servers: the same item can
// be visible in equipment, the bag and a detail panel simultaneously.
const ink = '#090f20', bronze = '#8a4b2a', gold = '#e4a451', gilt = '#ffdf91', glint = '#fff6ce';
const tide = ['#123354', '#057cab', '#37dbef', '#dcffff'];
const path = (fill, d, stroke, width = 2) => `<path fill="${fill}" d="${d}"${stroke ? ` stroke="${stroke}" stroke-width="${width}"` : ''}/>`;
const group = (transform, art) => `<g transform="${transform}">${art}</g>`;
// Fallback art carries a natural pixel size like the real icons; CSS
// centres it unscaled and only caps it to the cell when it would overflow.
const svg = art => `<svg class="gear-art" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" stroke-linejoin="round">${art}</svg>`;
// Belt occupies 2x1 cells, so its icon is drawn on a 2:1 canvas instead of
// forcing a square icon into the wide cell with CSS height constraints.
const svgWide = art => `<svg class="gear-art" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 64" width="96" height="48" stroke-linejoin="round">${art}</svg>`;

// A high table, dark pavilion and a single hard reflection stay legible at 40px.
function jewel([dark, mid, light, flash], x, y, size, height = size) {
  return group(`translate(${x} ${y}) scale(${size / 10} ${height / 10})`,
    path(dark, 'M0-10 9-3 7 5 0 10-8 4-9-3Z', gilt, 2) +
    path(mid, 'M0-10 9-3 0 6-9-3Z') +
    path(light, 'M0-10 4-3-3 2-9-3ZM0 6 9-3 7 5 0 10Z') +
    path(flash, 'M0-10-2-4-9-3Z'));
}

const relic = svg(path(bronze, 'M32 3 43 18 57 23 51 43 32 61 13 43 7 23 21 18Z', ink) +
  path(gold, 'M32 3 43 18 57 23 40 30 32 61 19 30 7 23 21 18Z') +
  path(glint, 'M32 3 26 21 7 23 21 18Z') + jewel(tide, 32, 31, 17, 21));

const ruby = ['#641535','#cb2449','#ff7953','#fff2b4'];
const jade = ['#09443d','#009c78','#6afbbc','#edfff3'];
const violet = ['#412764','#8845db','#e397ff','#fff3ff'];
const steel = '#537297', silver = '#a2c7db', frost = '#e4faff', shadow = '#233955';
const plate = d => path(steel, d, ink, 2.5);
const trim = d => path(gold, d, ink);
const line = (color, d, width = 2) => path('none', d, color, width);
const pair = art => art + group('translate(64 0) scale(-1 1)', art);
const pairWide = art => art + group('translate(128 0) scale(-1 1)', art);

// Build once, so repeated inventory refreshes only look up the finished markup.
const armorArt = {
  shield: svg(plate('M32 3Q43 12 58 12L55 35Q51 49 32 61Q13 49 9 35L6 12Q21 12 32 3Z') +
    path(shadow,'M32 8V56Q49 44 51 34L54 16Z') +
    line(gilt,'M32 7Q41 14 54 15L51 34Q48 46 32 56Q16 46 13 34L10 15Q23 14 32 7Z',3) +
    pair(path(gold,'M32 25 14 19 18 28 29 36 32 52Z') + path(glint,'M14 19 32 25V29Z')) + jewel(ruby,32,30,9,12)),
  // Quiver shares the offhand slot with shields: arrows fletching-up out of a
  // tapered leather bag, so it never reads as a shield at inventory size.
  quiver: svg(
    line(ink,'M21 30 15 8M32 30V4M43 30 49 8',5) + line(bronze,'M21 30 15 8M32 30V4M43 30 49 8',2.5) +
    path(ruby[2],'M15 2 20 12 12 14Z',ink) + path(jade[2],'M32 0 37 11 27 11Z',ink) +
    path(tide[2],'M49 2 52 14 44 12Z',ink) +
    path(bronze,'M16 27H48L43 57Q32 62 21 57Z',ink,2.5) +
    path(shadow,'M32 27H48L43 57Q37 60 32 61Z') +
    path(gold,'M15 24H49L48 33H16Z',ink) + path(glint,'M15 24H32L31 33H16Z') +
    line(gilt,'M19 42Q32 47 45 42',3) + line(ink,'M20 50Q32 55 44 50',2) +
    jewel(jade,32,44,7,9)),
  helmet: svg(plate('M9 35Q8 9 32 6Q56 9 55 35L58 49 41 59 32 50 23 59 6 49Z') +
    path(silver,'M12 29Q15 10 32 9L25 27Z') + path(shadow,'M32 9Q50 14 52 30L37 26Z') +
    pair(path(ink,'M10 31 32 35V51L24 55 20 41 13 39Z') + trim('M5 20 32 31V38L10 31Z') +
      path(silver,'M11 35 17 42 21 55 9 48Z')) + trim('M26 10 32 3 38 10 35 39 32 54 29 39Z') + jewel(tide,32,26,6,8)),
  body: svg(pair(plate('M32 16 20 6 7 12 3 27 14 31 18 43 14 54 32 60Z') +
    path(shadow,'M32 18 19 10 11 27 18 41 32 49Z') + path(silver,'M32 27 18 19 12 28 25 37 32 35Z') +
    trim('M3 27 7 12 20 6 23 15 12 18 9 26Z') + path(glint,'M7 12 20 6 13 14 3 27Z') +
    path(gold,'M15 38 32 45V50L17 44ZM15 51 32 55V59L14 54Z')) +
    trim('M19 7 32 14 45 7 42 18 32 29 22 18Z') + jewel(ruby,32,26,8,11)),
  gloves: svg(group('rotate(22 32 32)', plate('M18 44 8 29Q7 20 14 23L19 28 17 12Q19 5 25 10L27 19 27 6Q32 1 35 7L36 18 38 8Q44 5 46 12L45 23 48 15Q54 12 55 20L51 35 45 44Z') +
    path(silver,'M19 29 24 24 48 23 40 38 26 40Z') + line(shadow,'M26 14 28 25M36 13 36 23M45 17 43 25M19 28 23 34') +
    trim('M15 39 48 37 49 56 16 58Z') + path(bronze,'M19 43 45 41 46 52 19 54Z') + jewel(jade,32,47,8,9))),
  boots: svg(plate('M12 8 46 5 39 32 45 40Q60 42 60 52L55 57H12L10 44 16 32Z') +
    path(shadow,'M16 14 26 17 24 35 16 47 11 44 17 32Z') + path(silver,'M29 17 42 14 36 32 26 37Z') +
    trim('M8 7 47 4 45 14 28 20 11 16Z') + path(glint,'M9 8 44 5 25 11Z') +
    trim('M13 33 40 28 42 37 13 43Z') + jewel(tide,33,35,6) + path(silver,'M38 49 46 41Q55 43 57 49Z') + trim('M10 50H60L56 58H36L26 55V58H11Z')),
  belt: svgWide(path(bronze,'M4 18Q64 5 124 18V46Q64 59 4 46Z',ink,3) +
    path(ink,'M9 19Q64 9 119 19Q64 28 9 19Z') + line(gold,'M5 22Q64 33 123 22M5 43Q64 54 123 43',3) +
    pairWide(path(gilt,'M14 27 19 32 14 37 10 32Z') + path(gilt,'M30 25 34 32 30 39 26 32Z')) +
    trim('M45 15 64 10 83 15 81 49 64 56 47 49Z') +
    path(glint,'M45 15 64 10 83 15 53 20 47 49Z') + jewel(ruby,64,33,12,13)),
  amulet: svg(pair(line(ink,'M5 8Q8 24 32 36',7) + line(gold,'M5 8Q8 24 32 36',4) +
    line(glint,'M4 8 8 16M12 21 19 26')) + trim('M32 19 41 28 54 31 44 49 32 61 20 49 10 31 23 28Z') +
    pair(path(gilt,'M10 31 32 36 20 46Z')) + jewel(violet,32,40,13,16)),
};

function ringArt(color, metal = gold, shine = gilt) {
  return svg(group('rotate(26 32 32)', line(ink,'M32 17a18 19 0 1 0 .1 0Z',12) +
    line(bronze,'M32 17a18 19 0 1 0 .1 0Z',9) + line(metal,'M32 16a18 19 0 1 0 .1 0Z',6) +
    line(shine,'M14 33Q12 48 26 53M49 30Q52 38 47 44',3) +
    path(metal,'M10 29 13 13 32 18 51 13 54 29 32 23Z',ink) + jewel(color,32,16,14,13)));
}
const rings = new Map([
  ['珊瑚戒指',ringArt(ruby)], ['锻铁戒指',ringArt(ruby,steel,silver)],
  ['月光石戒指',ringArt(tide,silver,frost)], ['双玉戒指',ringArt(jade)],
]);
const defaultRing = ringArt(tide);

const diagonal = art => svg(group('translate(32 32) rotate(45) scale(.8) translate(-32 -32)', art));
const haft = path(bronze,'M28 13H36V64L32 69 28 64Z',ink) + path(gold,'M29 17H31V62H29ZM27 58H37V64H27Z');
const hilt = path(bronze,'M27 45H37V64L32 68 27 64Z',ink) + trim('M13 40 32 45 51 40 47 49 32 53 17 49Z') + jewel(ruby,32,48,6);
const mainArt = {
  sword: diagonal(plate('M32-6 40 8 39 46H25L24 8Z') + path(frost,'M32-6V45H25L24 8Z') + path(silver,'M32-6 40 8 36 33Z') + hilt),
  dagger: diagonal(plate('M41-2Q39 14 45 28L32 46 20 34Q17 16 41-2Z') + path(frost,'M41-2Q18 16 20 34L31 44Q25 22 41-2Z') +
    path(tide[2],'M39 10 40 28 32 38Z') + group('translate(0 -5)',hilt)),
  axe: diagonal(haft + group('translate(6.4 2) scale(.8)', plate('M32 6 16 10 10 4Q-2 20 5 36L19 29 16 22 32 20 48 22 45 29 59 36Q66 20 54 4L48 10Z') +
    pair(path(frost,'M10 4Q-2 20 5 36L12 32Q7 17 15 10Z') + path(silver,'M14 13 31 8V16Z')) + trim('M24 6 32-3 40 6 39 22 32 29 25 22Z') + jewel(ruby,32,13,7,9))),
  mace: diagonal(haft + plate('M12 9 20 2 44 2 52 9 52 25 43 33H21L12 25Z') +
    pair(path(silver,'M12 9 20 2 23 12 20 30 12 25Z') + path(frost,'M12 9 20 2 32 2 25 9Z')) + trim('M24 2 32-3 40 2 40 31 32 37 24 31Z') + jewel(tide,32,16,8,12)),
  bow: diagonal(line(gilt,'M33-3 9 32 33 67') + line(ink,'M33-3Q27 8 43 15Q59 32 43 49Q27 56 33 67',10) +
    line(gold,'M33-3Q27 8 43 15Q59 32 43 49Q27 56 33 67',6) + line(glint,'M31 1Q32 10 43 14M46 44Q41 51 34 54') + jewel(jade,51,32,7,11)),
  wand: diagonal(trim('M32 65 26 23 38 23Z') + path(glint,'M32 56 29 26H33Z') + trim('M14 11 32 22 50 11 43 26 32 35 21 26Z') + jewel(violet,32,12,11,15)),
  staff: diagonal(haft + trim('M38-3Q63 15 34 35Q7 23 19 4L29-3Q20 22 33 24Q47 20 38-3Z') +
    path(glint,'M29-3Q14 19 33 28Q4 20 29-3Z') + jewel(tide,33,10,8,10) + jewel(tide,32,34,5)),
  sceptre: diagonal(haft + trim('M12 6 24 14 32-4 40 14 52 6 45 27 32 39 19 27Z') +
    path(gilt,'M12 6 24 14 32 34 19 27ZM32-4 41 15 32 21Z') + jewel(ruby,32,18,10,13) + trim('M22 33H42L39 39H25Z')),
  claw: diagonal(pair(plate('M10 37Q8 12 21 5L20 39Z') + path(frost,'M10 37Q8 12 21 5L14 26Z')) +
    plate('M25 38 28 7 32-5 37 8 39 38Z') + path(frost,'M32-5 32 35H25L28 7Z') + trim('M7 30 32 36 57 30 51 45 41 54 23 54 13 45Z') + jewel(jade,32,43,11,12)),
};

// Shields and quivers share slot 'offhand'; only the base type tells them
// apart, so every offhand display must go through this check.
export const isQuiver = item =>
  item?.slot === 'offhand' && (item.type === 'Quiver' || baseDefinition(item)?.type === 'Quiver');

// Hand-drawn fallback art, the single missing-icon path for gear:
// real icon (poe-icon.mjs gearIconImg: unique > base) wins in gearArt
// below; only when no real art was fetched does this priority apply —
// named ring art > default ring, quiver > shield (offhand), weapon
// type art, slot art, then the generic relic.
const RING_SLOTS = new Set(['ring', 'ring1', 'ring2']);
function fallbackGearArt(item) {
  const slot = item?.slot;
  if (RING_SLOTS.has(slot)) {
    return rings.get(item.baseName ?? item.name) ?? defaultRing;
  }
  if (slot === 'offhand') return isQuiver(item) ? armorArt.quiver : armorArt.shield;
  const art = slot === 'weapon' ? mainArt[item.weaponType] : armorArt[slot];
  return typeof art === 'string' ? art : relic;
}

export const gearArt = item => gearIconImg(item) || fallbackGearArt(item);

// Small line-icon names (paths live in app.mjs — that table is outside
// this module) for mini slots and item rows. One resolver, explicit
// priority: weapon type glyph (from WEAPON_TYPES, so each class of
// weapon keeps its own glyph) > quiver > slot glyph > 'gem'. Bag rings
// carry slot 'ring', equipped ones 'ring1'/'ring2'.
const slotIcons = {weapon:'sword',offhand:'shield',helmet:'helmet',body:'body',
  gloves:'gloves',boots:'boots',belt:'belt',amulet:'amulet',ring:'ring',ring1:'ring',ring2:'ring'};
export const slotIconName = id => slotIcons[id] || 'gem';
export function gearIcon(item) {
  if (item?.weaponType && WEAPON_TYPES[item.weaponType]) return WEAPON_TYPES[item.weaponType].icon;
  if (isQuiver(item)) return 'quiver';
  return slotIconName(item?.slot);
}
