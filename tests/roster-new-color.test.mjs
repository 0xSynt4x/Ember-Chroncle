import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const css=fs.readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');

test('无存档时新建角色保持金色主按钮，不被样板灰卡压掉',()=>{
  const grey=css.indexOf('.roster-card,.class-card{border:1px solid var(--line);border-radius:11px;background:#101218');
  const gold=css.indexOf('.roster-page .roster-new:only-child{background:linear-gradient(115deg,#ffd599,#e6a755)');
  assert.ok(grey>=0,'样板灰卡规则应在');
  assert.ok(gold>grey,'金色规则必须在无层尾部、灰卡规则之后，否则 layer 里的金色会被压掉变灰');
  assert.match(css,/\.roster-page \.roster-new:only-child :is\(strong,\.icon\)\{color:#2c2317\}/);
  assert.match(css,/\.roster-page \.roster-new\{border-color:#e9ba77/);
});
