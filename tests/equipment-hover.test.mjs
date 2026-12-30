import test from 'node:test';
import assert from 'node:assert/strict';
import {previewPlacement,compareNearSide} from '../src/ui/equipment-hover.mjs';

test('tall previews use available side space before shortening the card',()=>{
  const box={left:70,right:210,top:260,bottom:330};
  assert.equal(previewPlacement(box,560,450,900,600).left,214);
  assert.equal(previewPlacement({...box,left:700,right:840},560,450,900,600).left,136);
  assert.equal(previewPlacement(box,560,450,600,600).maxHeight,258);
});

test('compare candidate sits on the mouse side, including after edge flip',()=>{
  // Card to the right of the pointer: near side is left.
  assert.equal(compareNearSide(100,214,560),'left');
  // Card flipped to the left of a right-edge trigger: near side is right.
  const box={left:700,right:840,top:260,bottom:330};
  const flipped=previewPlacement(box,560,450,900,600);
  assert.ok(flipped.left+560<=900-8);
  assert.equal(compareNearSide(770,flipped.left,560),'right');
  // Pointer over the left/right half of an above/below card.
  assert.equal(compareNearSide(200,136,560),'left');
  assert.equal(compareNearSide(600,136,560),'right');
});

test('equipment and gem previews stay inside the screen and off the trigger',()=>{
  for(const vw of [320,390,768,1024,1440])for(const vh of [240,560,900]){
    for(const left of [0,(vw-120)/2,vw-120])for(const y of [-30,0,vh/2,vh-70,vh-15]){
      const box={left,right:left+120,top:y,bottom:y+70};
      for(const width of [180,Math.min(560,vw-16)])for(const height of [85,340,1200]){
        const p=previewPlacement(box,width,Math.min(height,vh-16),vw,vh);
        const right=p.left+width,bottom=p.top+Math.min(height,p.maxHeight);
        assert.ok(p.left>=8&&p.top>=8&&right<=vw-8&&bottom<=vh-8&&p.maxHeight>0);
        assert.ok(right<=box.left-4||p.left>=box.right+4||bottom<=box.top-4||p.top>=box.bottom+4);
      }
    }
  }
});

test('hover content failure does not wedge the trigger',async()=>{
  const {readFile}=await import('node:fs/promises');
  const src=await readFile(new URL('../src/ui/equipment-hover.mjs',import.meta.url),'utf8');
  assert.match(src,/catch\(error\)\{[\s\S]*?return hide\(\);/);
  assert.match(src,/else if\(trigger&&trigger===current\)\{if\(tipOpen\(\)\)position\(\);else refresh\(\);\}/);
});
