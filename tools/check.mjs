import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const run = (...args) => execFileSync(process.execPath, args, {
  cwd: root, stdio: 'inherit', windowsHide: true,
});

function moduleFiles(directory){
  const result=[];
  const visit=current=>{
    for(const entry of readdirSync(path.join(root,current),{withFileTypes:true})){
      const next=path.join(current,entry.name);
      if(entry.isDirectory())visit(next);
      else if(entry.isFile()&&entry.name.endsWith('.mjs'))result.push(next);
    }
  };
  visit(directory);
  return result;
}

let checked = 0;
const syntaxOnly = process.argv.includes('--syntax-only');
for (const directory of ['src', 'scripts', 'tools', 'tests']) {
  for (const file of moduleFiles(directory)) {
    run('--check', file);
    checked++;
  }
}
console.log(`已检查 ${checked} 个模块的语法`);
if (syntaxOnly) process.exit(0);
const failed=[];
for(const script of [
  'import-pob-tree','import-pob-bases','import-pob-mods','import-pob-uniques',
  'import-pob-corruption','import-pob-eldritch','import-pob-spectres',
  'import-minion-gems','import-minion-actions','import-gem-levels',
  'import-gem-catalog-319','build-pob-support-catalog','build-gem-coverage-matrix','check-gem-coverage',
]){
  try{run(`tools/${script}.mjs`,'--check');}
  catch{failed.push(script);}
}
if(failed.length){
  console.error(`数据检查未通过 ${failed.length} 项：${failed.join('、')}`);
  process.exitCode=1;
}
