// Full suite runner: parallel per-file with timing, so slow files are visible
// and one hung file cannot block the rest. Usage: node tools/run-full-tests.mjs [concurrency]
import {spawn} from 'node:child_process';
import {readdirSync} from 'node:fs';
const files = readdirSync('tests').filter(f => f.endsWith('.test.mjs')).sort();
const concurrency = Number(process.argv[2] || 4);
const perFileTimeoutMs = 10 * 60 * 1000;
let index = 0; const results = [];
const started = Date.now();
async function worker() {
  while (index < files.length) {
    const file = files[index++];
    const t0 = Date.now();
    const out = await new Promise(resolve => {
      const child = spawn('node', ['--test', `tests/${file}`], {stdio: ['ignore', 'pipe', 'pipe'], detached: true});
      let text = '';
      const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } }, perFileTimeoutMs);
      child.stdout.on('data', d => text += d);
      child.stderr.on('data', d => text += d);
      child.on('close', code => { clearTimeout(timer); resolve({code, text}); });
    });
    const pass = Number(out.text.match(/pass (\d+)/)?.[1] || 0);
    const fail = Number(out.text.match(/fail (\d+)/)?.[1] || 0);
    results.push({file, seconds: (Date.now() - t0) / 1000, pass, fail, code: out.code});
    console.log(`${file} ${(Date.now() - t0) / 1000}s pass=${pass} fail=${fail}`);
  }
}
await Promise.all(Array.from({length: concurrency}, worker));
const totalPass = results.reduce((n, r) => n + r.pass, 0);
const totalFail = results.reduce((n, r) => n + r.fail, 0);
console.log(`\nTOTAL files=${results.length} pass=${totalPass} fail=${totalFail} wall=${((Date.now() - started) / 1000).toFixed(0)}s`);
console.log('SLOWEST:', results.sort((a, b) => b.seconds - a.seconds).slice(0, 10).map(r => `${r.file} ${r.seconds.toFixed(0)}s`).join(', '));
console.log('FAILING:', results.filter(r => r.fail).map(r => `${r.file}(${r.fail})`).join(', ') || 'none');
