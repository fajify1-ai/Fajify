import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {State} from '@faji/web-ui/client';

Object.assign(globalThis,{React});

test('permission errors offer retry without sending an authenticated Business user to Customer login',()=>{
 const html=renderToStaticMarkup(React.createElement(State,{
  error:'Your account does not have permission for this operation.',
  retry(){},
 }));
 assert.match(html,/Try again/);
 assert.doesNotMatch(html,/<a\b/);
});
