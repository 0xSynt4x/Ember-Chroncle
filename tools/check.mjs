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
for (const directory of ['src', 'scripts', 'tools', 'tests']) {
  for (const file of moduleFiles(directory)) {
    run('--check', file);
    checked++;
  }
}
console.log(`已检查 ${checked} 个模块的语法`);
run('tools/import-pob-tree.mjs', '--check');
run('tools/import-pob-bases.mjs', '--check');
run('tools/import-pob-mods.mjs', '--check');
run('tools/import-pob-uniques.mjs', '--check');
run('tools/import-pob-warcries.mjs', '--check');
run('tools/import-pob-corruption.mjs', '--check');
run('tools/import-pob-eldritch.mjs', '--check');
run('tools/import-pob-spectres.mjs', '--check');
run('tools/import-minion-gems.mjs', '--check');
run('tools/import-minion-actions.mjs', '--check');
run('tools/import-gem-levels.mjs', '--check');
run('tools/build-pob-support-catalog.mjs', '--check');
run('tools/build-gem-coverage-matrix.mjs', '--check');
run('tools/check-gem-coverage.mjs', '--check');
