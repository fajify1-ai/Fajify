import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('Business notification UI exposes filters, mark-all and contextual review actions',()=>{
 const component=readFileSync(new URL('../connected/BusinessNotifications.tsx',import.meta.url),'utf8');
 assert.match(component,/state=\$\{filter\}/);
 assert.match(component,/Mark all as read/);
 assert.match(component,/role="tablist"/);
 assert.match(component,/Review account KYC/);
 assert.match(component,/Review business verification/);
 assert.match(component,/read-all/);
});

test('Business notification responsive styles cover mobile, tablet and desktop',()=>{
 const css=readFileSync(new URL('../connected/styles.css',import.meta.url),'utf8');
 assert.match(css,/max-width:600px/);
 assert.match(css,/601px\) and \(max-width:1024px/);
 assert.match(css,/min-width:1025px/);
 assert.match(css,/safe-area-inset-bottom/);
});
