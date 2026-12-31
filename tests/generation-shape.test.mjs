import test from 'node:test';
import assert from 'node:assert/strict';
import {RARE_AFFIX_WEIGHTS,MAGIC_SECOND_AFFIX_CHANCE,
  rollRareAffixCount,rollMagicAffixCount,monsterItemLevel}
  from '../src/items/generation-shape.mjs';
import {createGame,generateItem,perform,serializeGame,deserializeGame}
  from '../src/core/engine.mjs';

const affixCount=item=>item.prefixes.length+item.suffixes.length;

test('rare affix count weights are the original 8:3:1',()=>{
  assert.deepEqual(RARE_AFFIX_WEIGHTS,[8,3,1]);
  // Deterministic boundaries over the 12-weight roll.
  assert.equal(rollRareAffixCount(()=>0),4);
  assert.equal(rollRareAffixCount(()=>7.999/12),4);
  assert.equal(rollRareAffixCount(()=>8/12),5);
  assert.equal(rollRareAffixCount(()=>10.999/12),5);
  assert.equal(rollRareAffixCount(()=>11/12),6);
  assert.equal(rollRareAffixCount(()=>.999999),6);
});

test('magic affix count is 1 or 2, never constant two',()=>{
  assert.equal(rollMagicAffixCount(()=>0),2);
  assert.equal(rollMagicAffixCount(()=>MAGIC_SECOND_AFFIX_CHANCE-.001),2);
  assert.equal(rollMagicAffixCount(()=>MAGIC_SECOND_AFFIX_CHANCE),1);
  assert.equal(rollMagicAffixCount(()=>.999999),1);
});

test('monster item level follows monster rarity',()=>{
  assert.equal(monsterItemLevel(68,'normal'),68);
  assert.equal(monsterItemLevel(68,'magic'),69);
  assert.equal(monsterItemLevel(68,'rare'),70);
  assert.equal(monsterItemLevel(68,'unique',true),70);
  assert.equal(monsterItemLevel(99,'rare'),100);
  assert.equal(monsterItemLevel(68,'normal',false,4),72);
});

test('generated magic items have 1-2 affixes, at most 1 prefix 1 suffix',()=>{
  const s=createGame('ranger',4242);
  const counts=new Set();
  for(let i=0;i<30;i++){
    const item=generateItem(s,85,'magic');
    assert.ok(item.prefixes.length<=1&&item.suffixes.length<=1);
    assert.ok(affixCount(item)>=1&&affixCount(item)<=2);
    counts.add(affixCount(item));
  }
  assert.deepEqual([...counts].sort(),[1,2]);
});

test('generated rare items have 4-6 affixes',()=>{
  const s=createGame('ranger',777);
  const counts=new Set();
  for(let i=0;i<30;i++){
    const item=generateItem(s,85,'rare');
    assert.ok(item.prefixes.length<=3&&item.suffixes.length<=3);
    assert.ok(affixCount(item)>=4&&affixCount(item)<=6);
    counts.add(affixCount(item));
  }
  assert.deepEqual([...counts].sort(),[4,5,6]);
});

test('transmute/alteration/alchemy/chaos/augment/regal affix counts',()=>{
  const s=createGame('ranger',20261231);
  for(const id of ['transmute','alteration','alchemy','chaos','augment','regal'])
    s.currency[id]=1000;
  const magicCounts=new Set(),rareCounts=new Set();
  for(let i=0;i<12;i++){
    const item=generateItem(s,85,'normal','body');
    s.inventory=[item];
    assert.ok(perform(s,'craft',{id:item.id,currency:'transmute'}).ok);
    assert.equal(item.rarity,'magic');
    assert.ok(affixCount(item)>=1&&affixCount(item)<=2);
    magicCounts.add(affixCount(item));
    assert.ok(perform(s,'craft',{id:item.id,currency:'alteration'}).ok);
    assert.ok(affixCount(item)>=1&&affixCount(item)<=2);
    if(affixCount(item)===1){
      assert.ok(perform(s,'craft',{id:item.id,currency:'augment'}).ok);
      assert.equal(affixCount(item),2);
    }
    const before=affixCount(item);
    assert.ok(perform(s,'craft',{id:item.id,currency:'regal'}).ok);
    assert.equal(item.rarity,'rare');
    assert.equal(affixCount(item),before+1);
    assert.ok(perform(s,'craft',{id:item.id,currency:'chaos'}).ok);
    assert.ok(affixCount(item)>=4&&affixCount(item)<=6);
    rareCounts.add(affixCount(item));
  }
  assert.deepEqual([...magicCounts].sort(),[1,2]);
  assert.ok(rareCounts.has(4));
  for(let i=0;i<8;i++){
    const item=generateItem(s,85,'normal','body');
    s.inventory=[item];
    assert.ok(perform(s,'craft',{id:item.id,currency:'alchemy'}).ok);
    assert.equal(item.rarity,'rare');
    assert.ok(affixCount(item)>=4&&affixCount(item)<=6);
  }
  // Save round-trip with the new shapes.
  const restored=deserializeGame(serializeGame(s));
  assert.ok(restored.inventory.length>=1);
});
