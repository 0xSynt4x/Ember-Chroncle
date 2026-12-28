import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {itemDetail,gridCell} from '../src/items/wardrobe.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';

function candidate(s,english){
  const base=ITEM_BASES.find(b=>b.english===english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(s,base.requirements.level,'normal',slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  return item;
}

test('equipment card shows full requirement line, unmet entries red (PoE style)',()=>{
  const s=createGame('witch',7);
  s.level=100;
  const easy=candidate(s,'Iron Ring');
  const met=itemDetail(s,easy,null,String).html;
  assert.doesNotMatch(met,/PoB|游戏穿戴|req-unmet/);
  assert.match(met,/plate-requirements">需求：<span class="">等级 \d+<\/span>/);
  assert.match(met,/gem-chips/);
  assert.match(met,/gem-chip/);
  s.level=1;
  const hard=candidate(s,'Quartz Wand');
  const unmet=itemDetail(s,hard,null,String).html;
  assert.doesNotMatch(unmet,/PoB|游戏穿戴/);
  assert.match(unmet,/plate-requirements">需求：<span class="req-unmet">等级 18<\/span>/);
  assert.match(unmet,/<span class="req-unmet">智慧 65<\/span>/);
  assert.match(gridCell(s,hard,String),/grid-item normal unusable[\s\S]*req-mark/);
  // Requirement entries render on one line in hover cards, not stacked.
  const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
  assert.match(css,/\.plate-requirements span[^{]*\{display:inline\}/);
  assert.match(css,/\.plate-requirements\{[^}]*white-space:nowrap\}/);
});

test('no visible PoB wording remains in UI sources',()=>{
  const files=[...readdirSync(new URL('../src/ui',import.meta.url)).map(name=>'src/ui/'+name),
    'src/items/wardrobe.mjs','src/app.mjs'];
  for(const file of files){
    const source=readFileSync(new URL('../'+file,import.meta.url),'utf8');
    for(const line of source.split('\n')){
      if(/^\s*\/\//.test(line))continue;
      // Internal identifiers and label-stripping regexes are not display text.
      const visible=line.replace(/pob[A-Z]\w*/g,'').replace(/pob-[\w-]+/g,'')
        .replace(/startsWith\('PoB '\)/g,'').replace(/replace\(\/\^PoB [^)]+\)/g,'');
      assert.doesNotMatch(visible,/PoB/,`${file}: ${line.trim().slice(0,120)}`);
    }
  }
});
