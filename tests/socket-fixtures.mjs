import {createSocketLayout} from '../src/items/socket-layout.mjs';

export function socketLayoutWithMainLink(colors, mainGroupSize = colors.length) {
  const linkedCount=Math.min(colors.length,mainGroupSize);
  const linkGroups=linkedCount?[Array.from({length:linkedCount},(_,index)=>index)]:[];
  for(let index=linkedCount;index<colors.length;index++)linkGroups.push([index]);
  return createSocketLayout(colors,linkGroups);
}
