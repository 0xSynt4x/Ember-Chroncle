import {readFileSync,writeFileSync} from 'node:fs';
import {translatePassive} from './pob-passives.mjs';
import {ascLineStats} from '../src/game/ascendancy-effects.mjs';
// 3.19 定版 (AGENTS.md): ascendancy trees come from the vendored PoB
// TreeData/3_19/tree.lua, next to this repo (Ember-Chroncle/vendor).
const path=new URL('../../vendor/PathOfBuilding-v2.67.2/src/TreeData/3_19/tree.lua',import.meta.url);
const lines=readFileSync(path,'utf8').split(/\r?\n/);
let index=1;
function table(){
  const keyed=lines[index].trimStart().startsWith('[');
  const result=keyed?{}:[];
  for(;index<lines.length;){
    const line=lines[index++].trim().replace(/,$/,'');
    if(line==='}')return result;
    // 3.19 tree.lua also keys sprite tables by float zoom (e.g. [0.1246]).
    const field=keyed&&line.match(/^\[("[^"]+"|-?[\d.]+)\]= (.*)$/);
    if(keyed&&!field)throw new Error('line '+index+': '+line);
    const literal=keyed?field[2]:line;
    const value=literal==='{'?table():literal==='{}'?[]:JSON.parse(literal);
    if(keyed)result[JSON.parse(field[1])]=value;else result.push(value);
  }
}
const tree=table();
// Only the 19 standard ascendancies ship. The whitelist also guards
// against bloodline ascendancies (Primalist/Warden/Warlock and kin)
// if the source tree ever moves past 3.19.
const ASCENDANCIES=new Set(['Juggernaut','Berserker','Chieftain','Deadeye',
  'Raider','Pathfinder','Elementalist','Occultist','Necromancer','Slayer',
  'Gladiator','Champion','Inquisitor','Hierophant','Guardian','Assassin',
  'Saboteur','Trickster','Ascendant']);
const asc={};
let unsupported=0,unmapped=0,total=0;
for(const node of Object.values(tree.nodes)){
  if(!node.ascendancyName||!node.skill)continue;
  if(!ASCENDANCIES.has(node.ascendancyName))continue;
  const name=node.ascendancyName;
  asc[name]??=[];
  const fields=node.isAscendancyStart?{name:'起点',stats:{},description:''}:translatePassive(node);
  total++;unsupported+=(fields.unsupported||[]).length;
  // Lines the translator could not cover are wired by
  // src/game/ascendancy-effects.mjs; lines with no rule there stay
  // not effective and are labelled as such in the description
  // instead of silently doing nothing (repo AGENTS.md).
  // "Can Allocate Passives from the X's starting point" is settled by
  // the Path of X starting-point allocation in passive-points.mjs, not
  // by a stat rule here, so it is not labelled not-effective.
  const dead=(fields.unsupported||[]).filter(line=>!ascLineStats(line)
    &&!/^Can Allocate Passives from the \w+'s starting point$/.test(line.trim())
    &&!/^Grants \d+ Passive Skill Points?$/.test(line.trim()));
  unmapped+=dead.length;
  const description=[fields.description==='仅供路径连接。'?'':fields.description,
    ...dead.map(line=>'未生效：'+line.replace(/\s+/g,' '))].filter(Boolean).join('，');
  asc[name].push({id:node.skill,pobName:node.name,name:fields.name||node.name,notable:!!node.isNotable,start:!!node.isAscendancyStart,
    stats:fields.stats||{},conditions:fields.conditions||[],description,
    lines:node.stats||[],unsupported:fields.unsupported||[],
    connections:[...node.out,...node.in].map(Number)});
}
for(const k of Object.keys(asc)){
  const ids=new Set(asc[k].map(n=>n.id));
  for(const n of asc[k])n.connections=n.connections.filter(id=>ids.has(id));
  console.log(k,asc[k].length,'notables',asc[k].filter(n=>n.notable).length,
    'start',asc[k].filter(n=>n.start).length);
}
if(Object.keys(asc).length!==ASCENDANCIES.size)
  throw new Error('expected '+ASCENDANCIES.size+' ascendancies, got '+Object.keys(asc).length);
console.log('nodes',total,'unsupported lines',unsupported,'unmapped lines',unmapped);
writeFileSync(new URL('../src/data/ascendancy-data.mjs',import.meta.url),
 '// PoB 3.19 ascendancy trees (vendor TreeData/3_19/tree.lua, tools/gen-ascendancy.mjs).\n'+
 'export const ASCENDANCY_TREES='+JSON.stringify(asc)+';\n');
