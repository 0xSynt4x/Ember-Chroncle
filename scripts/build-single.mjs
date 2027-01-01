// 把游戏打包成一个可直接双击打开的 HTML。
// 用法：node scripts/build-single.mjs            → dist/Ember-Chroncle.html
//       node scripts/build-single.mjs --esbuild <esbuild可执行文件路径>
// 打包器随项目自带：tools/esbuild/esbuild.exe（Windows x64，esbuild 0.28.2，MIT 许可证在同目录）。
// 换到别的系统时，用 --esbuild 或环境变量 ESBUILD 指向对应的 esbuild 可执行文件。
import fs from 'node:fs/promises';
import path from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';

const projectRoot=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const sourceDir=path.join(projectRoot,'src');
const outDir=path.join(projectRoot,'dist');
const outFile=path.join(outDir,'Ember-Chroncle.html');
const BUNDLED_ESBUILD=path.join(projectRoot,'tools','esbuild','esbuild.exe');

const arg=process.argv.indexOf('--esbuild');
const esbuild=arg>0?process.argv[arg+1]:process.env.ESBUILD||BUNDLED_ESBUILD;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

// 打包器位置：显式给的路径，或项目自带那份；都不存在就明确报出缺哪个文件。
async function resolveEsbuild(candidate){
  try{if((await fs.stat(candidate)).isFile())return candidate;}catch{/* fall through */}
  throw new Error(
    `找不到打包器 esbuild：${candidate}\n`+
    (candidate===BUNDLED_ESBUILD
      ?'项目自带的打包器文件缺失（tools/esbuild/esbuild.exe）。从备份恢复该文件，或用 --esbuild <路径> / 环境变量 ESBUILD 指定一份。'
      :'用 --esbuild <路径> 指定，或设置环境变量 ESBUILD。'));
}

const jsFile=path.join(outDir,'.app.bundle.js');
const t0=Date.now();
try{
  const bin=await resolveEsbuild(esbuild);
  await fs.mkdir(outDir,{recursive:true});
  // 自带的是平台 exe，可直接执行；若有人用 --esbuild 指向 npm 里无扩展名的 bin 脚本，则交给 node 跑（Windows 不能直接执行无扩展名脚本）。
  const isScript=!/\.exe$/i.test(bin);
  // The interface already needs modern browsers (container queries,
  // Popover, etc.). Preserve native object spread: downleveling it to
  // property-by-property helpers made multi-skill combat CPU-bound.
  await promisify(execFile)(isScript?process.execPath:bin,[...(isScript?[bin]:[]),path.join(sourceDir,'app.mjs'),'--bundle','--format=iife','--target=es2020','--charset=utf8','--legal-comments=none',`--outfile=${jsFile}`],{cwd:sourceDir,windowsHide:true});

  const [html,baseCss,favicon,bundle]=await Promise.all([
    fs.readFile(path.join(sourceDir,'index.html'),'utf8'),
    fs.readFile(path.join(sourceDir,'styles.css'),'utf8'),
    fs.readFile(path.join(sourceDir,'favicon.svg'),'utf8'),
    fs.readFile(jsFile,'utf8'),
  ]);
  await fs.unlink(jsFile).catch(()=>{});
  const talentCss=await fs.readFile(path.join(sourceDir,'talent-view.css'),'utf8');
  const jewelCss=await fs.readFile(path.join(sourceDir,'jewel-view.css'),'utf8');
  const theme=await fs.readFile(path.join(sourceDir,'ember.css'),'utf8');
  const css=baseCss.replace("@import url('./talent-view.css') layer(talent);",()=>`@layer talent {\n${talentCss}\n}`)
    .replace("@import url('./ember.css') layer(ember);",()=>`@layer ember {\n${theme}\n}`)
    .replace("@import url('./jewel-view.css');",()=>jewelCss);
  if(/@import\s/i.test(css))throw new Error('样式仍含外部导入，无法生成离线单文件。');

  // 内联安全：样式里出现 </style、脚本里出现 </script 都会提前结束标签。
  if(/<\/style/i.test(css))throw new Error('styles.css 含有 </style，无法安全内联。');
  if(/<\/script/i.test(bundle))throw new Error('打包后的脚本含有 </script，无法安全内联。');

  const icon=`data:image/svg+xml,${encodeURIComponent(favicon.trim())}`;
  // 🔴 内联脚本的 defer 是摆设（只对外链脚本有效，实测内联照样立刻执行）；模块脚本则自带「等 DOM 解析完」。
  //   所以脚本不能留在 <head>：必须挪到 </body> 前，否则 app.mjs 给 #modal 绑事件时拿到 null，页面停在加载文案。
  const head=html
    .replace(/<link rel="icon"[^>]*>/,`<link rel="icon" href="${icon}" type="image/svg+xml">`)
    .replace(/<link rel="stylesheet"[^>]*>/,()=>`<style>\n${css}\n</style>`)
    .replace(/<script type="module"[^>]*><\/script>\s*/,'');
  let out=head.replace(/<\/body>/,()=>`<script>\n${bundle}\n</script>\n</body>`);
  // 单文件在 file:// 下没有外部文件可取：资源提示全部去掉。
  out=out.replace(/<(link|script)[^>]*(?:rel="(?:preload|prefetch|modulepreload|preconnect|dns-prefetch)"|type="importmap")[^>]*>\s*/g,'');

  // 自检：占位都已替换、脚本在 </body> 前、产物不再引用任何本地文件。
  const scriptAt=out.indexOf('<script>\n'), bodyEnd=out.lastIndexOf('</body>');
  if(scriptAt<0||scriptAt>bodyEnd)throw new Error('脚本没有落到 </body> 前，会在页面解析完成前执行。');
  for(const pat of [/rel="stylesheet"/,/type="module"/,/src="\.\/|href="\.\//]){
    if(pat.test(out))throw new Error(`产物仍有未内联的引用：${pat}`);
  }

  await fs.writeFile(outFile,out,'utf8');
  const bytes=Buffer.byteLength(out);
  const kb=n=>(n/1024).toFixed(0)+' KB';
  console.log([
    `已生成 ${path.relative(projectRoot,outFile)}`,
    `  脚本 ${kb(Buffer.byteLength(bundle))} · 样式 ${kb(Buffer.byteLength(css))} · 合计 ${kb(bytes)} · ${Date.now()-t0}ms`,
    `  双击即可打开；存档按文件位置隔离，与 localhost:5173 的存档互不相通。`,
  ].join('\n'));
}catch(error){
  console.error('打包失败：'+error.message);
  process.exitCode=1;
}
