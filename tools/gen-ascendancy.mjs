import {readFileSync,writeFileSync} from 'node:fs';
import {translatePassive} from './pob-passives.mjs';
const path='/home/hatch/workspace/projects/Ember-Chroncle/vendor/PathOfBuilding-v2.67.2/src/TreeData/3_29/tree.lua';
const lines=readFileSync(path,'utf8').split(/\r?\n/);
let index=1;
function table(){
  const keyed=lines[index].trimStart().startsWith('[');
  const result=keyed?{}:[];
  for(;index<lines.length;){
    const line=lines[index++].trim().replace(/,$/,'');
    if(line==='}')return result;
    const field=keyed&&line.match(/^\[("[\w ]+"|\d+)\]= (.*)$/);
    if(keyed&&!field)throw new Error('line '+index+': '+line);
    const literal=keyed?field[2]:line;
    const value=literal==='{'?table():literal==='{}'?[]:JSON.parse(literal);
    if(keyed)result[JSON.parse(field[1])]=value;else result.push(value);
  }
}
const tree=table();
// Only the 19 standard ascendancies ship. The 3.29 tree also carries
// bloodline ascendancies (Primalist/Warden/Warlock and kin); without
// this whitelist a rerun would silently overwrite ascendancy-data.mjs
// with bloodline trees the game does not support.
const ASCENDANCIES=new Set(['Juggernaut','Berserker','Chieftain','Deadeye',
  'Raider','Pathfinder','Elementalist','Occultist','Necromancer','Slayer',
  'Gladiator','Champion','Inquisitor','Hierophant','Guardian','Assassin',
  'Saboteur','Trickster','Ascendant']);
const asc={};
let unsupported=0,total=0;
for(const node of Object.values(tree.nodes)){
  if(!node.ascendancyName||!node.skill)continue;
  if(!ASCENDANCIES.has(node.ascendancyName))continue;
  const name=node.ascendancyName;
  asc[name]??=[];
  const fields=node.isAscendancyStart?{name:'起点',stats:{},description:''}:translatePassive(node);
  total++;unsupported+=(fields.unsupported||[]).length;
  asc[name].push({id:node.skill,pobName:node.name,name:fields.name||node.name,notable:!!node.isNotable,start:!!node.isAscendancyStart,
    stats:fields.stats||{},conditions:fields.conditions||[],description:fields.description||'',
    unsupported:fields.unsupported||[],connections:[...node.out,...node.in].map(Number)});
}
for(const k of Object.keys(asc)){
  const ids=new Set(asc[k].map(n=>n.id));
  for(const n of asc[k])n.connections=n.connections.filter(id=>ids.has(id));
  console.log(k,asc[k].length,'start',asc[k].filter(n=>n.start).length);
}
if(Object.keys(asc).length!==ASCENDANCIES.size)
  throw new Error('expected '+ASCENDANCIES.size+' ascendancies, got '+Object.keys(asc).length);
console.log('nodes',total,'unsupported lines',unsupported);
writeFileSync('src/data/ascendancy-data.mjs',
 '// PoB 3.29 ascendancy trees.\nexport const ASCENDANCY_TREES='+JSON.stringify(asc)+';\n');
