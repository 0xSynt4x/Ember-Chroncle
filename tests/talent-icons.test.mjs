import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {TALENT_ICON_IMAGES,TALENT_NODE_ICONS,MASTERY_NODE_ICONS,talentIconUri,masteryIconUri}
  from '../src/data/talent-icons.mjs';
import {TREE_NODES} from '../src/core/talent-tree.mjs';
import {ASCENDANCY_TREES} from '../src/data/ascendancy-data.mjs';
import {masteryClusters} from '../src/core/mastery.mjs';
import {createTalentView} from '../src/ui/talent-view.mjs';
import {createGame} from '../src/core/engine.mjs';

// Original 3.19 passive icons (2026-12-31 boundary: talent icons must be
// the original art; map/jewel custom icons are untouched by this batch).

test('天赋原版图标覆盖主树非插槽节点与全部升华节点',()=>{
  const main=TREE_NODES.filter(n=>!n.isJewelSocket);
  assert.equal(main.length,1727);
  for(const n of main)assert.ok(TALENT_NODE_ICONS[n.pobId],`main ${n.pobId} ${n.pobName}`);
  // Jewel sockets keep the local gem glyph (original icon is blank).
  for(const n of TREE_NODES.filter(n=>n.isJewelSocket))
    assert.equal(TALENT_NODE_ICONS[n.pobId],undefined,`socket ${n.pobId}`);
  const asc=Object.values(ASCENDANCY_TREES).flat();
  assert.equal(asc.length,337);
  for(const n of asc)assert.ok(TALENT_NODE_ICONS[n.id],`asc ${n.id} ${n.pobName}`);
  assert.equal(Object.keys(TALENT_NODE_ICONS).length,main.length+asc.length);
});

test('专精簇原版图标全覆盖',()=>{
  const clusters=masteryClusters();
  assert.equal(clusters.length,257);
  for(const c of clusters){
    assert.ok(masteryIconUri(c.pobId,true),`mastery selected ${c.pobId} ${c.type}`);
    assert.ok(masteryIconUri(c.pobId,false),`mastery connected ${c.pobId} ${c.type}`);
    assert.notEqual(masteryIconUri(c.pobId,true),masteryIconUri(c.pobId,false));
  }
  assert.equal(Object.keys(MASTERY_NODE_ICONS).length,clusters.length);
});

test('图标图片去重、双态齐全且为 WebP data URI',()=>{
  assert.equal(new Set(TALENT_ICON_IMAGES).size,TALENT_ICON_IMAGES.length);
  for(const uri of TALENT_ICON_IMAGES)
    assert.match(uri,/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/);
  for(const [pobId,pair] of Object.entries(TALENT_NODE_ICONS)){
    assert.equal(pair.length,2,`pair ${pobId}`);
    for(const index of pair)assert.ok(TALENT_ICON_IMAGES[index],`index ${pobId}`);
    assert.notEqual(talentIconUri(pobId,true),talentIconUri(pobId,false),`states ${pobId}`);
  }
  assert.equal(talentIconUri(999999999,true),'');
  assert.equal(masteryIconUri(999999999),'');
});

test('天赋树节点渲染原版图标：已点 active、未点 inactive，起点与插槽保留 glyph',()=>{
  const state=createGame('witch',7);
  const notable=TREE_NODES.find(n=>n.kind==='notable'&&!n.isJewelSocket);
  state.allocated=[...state.allocated,notable.id];
  const allocated=new Set(state.allocated);
  const view=createTalentView({getState:()=>state,act:()=>{},icon:name=>`<svg data-glyph="${name}"></svg>`,
    openModal:()=>{},toast:()=>{}});
  const html=view.render();
  const chunks=html.split('<g class="tree-node ').slice(1);
  assert.equal(chunks.length,TREE_NODES.length);
  let iconCount=0;
  for(const chunk of chunks){
    const id=chunk.match(/data-id="([^"]+)"/)[1];
    const node=TREE_NODES.find(n=>n.id===id);
    if(node.kind==='start'||node.isJewelSocket){
      assert.doesNotMatch(chunk,/node-icon/,`${id} keeps glyph`);
      assert.match(chunk,/node-glyph/,`${id} glyph`);
    }else{
      iconCount++;
      assert.ok(chunk.includes(`<image class="node-icon" href="${talentIconUri(node.pobId,allocated.has(id))}"`),
        `${id} ${allocated.has(id)?'active':'inactive'} icon`);
    }
  }
  assert.equal(iconCount,1727-7);
});

test('升华按钮与专精行接入原版图标（双态）',()=>{
  const app=readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
  assert.match(app,/talentIconUri\(n\.id,on\)/);
  assert.match(app,/class="asc-node-icon"/);
  assert.match(app,/masteryIconUri\(c\.pobId,!!current\)/);
  assert.match(app,/class="school-icon/);
  const tool=readFileSync(new URL('../tools/fetch-talent-icons.py',import.meta.url),'utf8');
  assert.match(tool,/skills-3\.jpg/);
  assert.match(tool,/skills-disabled-3\.jpg/);
  assert.match(tool,/mastery-active-selected-3\.png/);
  assert.match(tool,/mastery-connected-3\.png/);
});
