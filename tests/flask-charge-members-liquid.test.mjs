import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const app=fs.readFileSync(new URL('../src/app.mjs',import.meta.url),'utf8');
const css=fs.readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
const engine=fs.readFileSync(new URL('../src/core/engine.mjs',import.meta.url),'utf8');
test('flask liquid double icon clip',()=>{
 assert.match(app,/flask-icon-stack/);assert.match(app,/flask-icon-dim/);assert.match(app,/flask-icon-fill/);
 assert.match(css,/clip-path:inset\(calc\(100% - var\(--fill/);
 assert.doesNotMatch(css,/\.flask-bottle:has\(\.poe-icon-flask\)\{filter:saturate/);
});
test('flask charges per member hooks',()=>{
 assert.match(engine,/grantMemberFlaskCharges\(s,stats,kind,isBoss\)/);
 assert.match(engine,/avgFlaskCharges/);
});
