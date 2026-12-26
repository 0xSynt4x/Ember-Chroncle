import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {createGame,generateItem} from '../src/core/engine.mjs';
import {itemDetail} from '../src/items/wardrobe.mjs';
import {ITEM_BASES,applyBase} from '../src/items/item-bases.mjs';

function candidate(s,english){
  const base=ITEM_BASES.find(b=>b.english===english);
  const slot=base.slot==='ring'?'ring1':base.slot;
  const item=generateItem(s,base.requirements.level,'normal',slot,base.weaponType);
  applyBase(item,base);
  s.inventory.push(item);
  return item;
}

test('equipment card hides met requirements and shows unmet ones red, gem-card style',()=>{
  const s=createGame('witch',7);
  s.level=100;
  const easy=candidate(s,'Iron Ring');
  const met=itemDetail(s,easy,null,String).html;
  assert.doesNotMatch(met,/PoB|游戏穿戴|gem-stats-unmet|需求等级/);
  assert.match(met,/gem-chips/);
  assert.match(met,/gem-chip/);
  s.level=1;
  const hard=candidate(s,'Quartz Wand');
  const unmet=itemDetail(s,hard,null,String).html;
  assert.doesNotMatch(unmet,/PoB|游戏穿戴/);
  assert.match(unmet,/gem-stats gem-stats-unmet plate-requirements/);
  assert.match(unmet,/<b>18<\/b><small>需求等级<\/small>/);
  assert.match(unmet,/<b>65<\/b><small>智慧<\/small>/);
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
