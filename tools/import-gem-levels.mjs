// Runtime numbers are pinned to PoB v2.21.1 (PoE 3.19). Importing the
// newer vendored source here would overwrite the approved numeric table.
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {pob319Root} from './pob-319-source.mjs';

execFileSync(process.execPath,[
  fileURLToPath(new URL('./align-gem-levels-319.mjs',import.meta.url)),
  pob319Root(),
  ...process.argv.slice(2).filter(arg=>!arg.startsWith('--pob-319=')),
],{stdio:'inherit',windowsHide:true});
