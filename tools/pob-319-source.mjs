import {existsSync,readFileSync,readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

// Fixed independently of the generated output: an accidental import must not
// change what counts as the approved source. Hashes use LF line endings.
export const POB_319_SOURCE_SHA256 = {
  'Gems.lua':'b6d5d1fc901969665292732332b397717a92116f2c6625cdcb49b14ba5f268e4',
  'Misc.lua':'67c9fb4a19331c8d2fc0f562706e11a4cb85b6c40711a0e411a8c11c5eabe435',
  'Skills/act_dex.lua':'ccfbb207158dbccc1d88adff0ff9103bd127ee087b2075bf3a4febe1abba7da8',
  'Skills/act_int.lua':'cdcaae20e06702ddd129d4457714b9b80f5ecfcd0887f6a369c37a9e712aaffa',
  'Skills/act_str.lua':'f189d0ddbe47776c5b319314a53979c16f81c0e43bce65f0e4d943e0ff87002f',
  'Skills/glove.lua':'f9c30c3403f196a09f537dc978b03f2e13ad89d40b5779d9e35a97c3469c9451',
  'Skills/minion.lua':'5f3344aaf8d444cc7350f7f87cc404f2bc5428abb61cc13ff80e6b9cdc75665a',
  'Skills/other.lua':'279d9bb029d280de9c404e06b6ea8c353340d788a6d8f6ad68cb2ad1f4dbdd0a',
  'Skills/spectre.lua':'0f51c3f53bc74bb5378abfef5339cd3d0093fcb3c7eb055a27528009b26aa437',
  'Skills/sup_dex.lua':'8913f4697caea88b82bbe562c4c5adb90283e8e67e8f485941a1fd68ae3cbbd6',
  'Skills/sup_int.lua':'656b2f6332937058e2601fa9e7bf9d7c1cbda9d534e40eaa29c70ac639ab8577',
  'Skills/sup_str.lua':'e462a07125610b10a59f6a3bbb838565a7aab032d9a0d895777d3f860094c9f0',
};

// This checkout is data for offline import/audit, never a runtime dependency.
export function pob319Root(explicitRoot){
  const argument=process.argv.find(arg=>arg.startsWith('--pob-319='))?.slice(10);
  const root=resolve(explicitRoot||argument||process.env.POB_319_ROOT
    ||fileURLToPath(new URL('../output/PathOfBuilding-2.21.1',import.meta.url)));
  if(!existsSync(resolve(root,'src/Data/Gems.lua')))
    throw Error('缺少 PoB v2.21.1 源码：请设置 POB_319_ROOT 或 --pob-319=<目录>。');
  for(const [file,expected] of Object.entries(POB_319_SOURCE_SHA256)){
    const text=readFileSync(resolve(root,'src/Data',file),'utf8').replaceAll('\r\n','\n');
    if(createHash('sha256').update(text).digest('hex')!==expected)
      throw Error(`PoB v2.21.1 源文件不符：${file}，拒绝覆盖 3.19 数据。`);
  }
  const skills=readdirSync(resolve(root,'src/Data/Skills')).filter(file=>file.endsWith('.lua')).sort();
  const expected=Object.keys(POB_319_SOURCE_SHA256).filter(file=>file.startsWith('Skills/'))
    .map(file=>file.slice(7)).sort();
  if(JSON.stringify(skills)!==JSON.stringify(expected))
    throw Error('PoB v2.21.1 技能源文件集合不符，拒绝混用其他版本。');
  return root;
}
