import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {SecuritySettings} from '@faji/web-auth/security';
Object.assign(globalThis,{React});
test('workspace security has the prototype primary action and retains guarded MFA tools',()=>{
 const html=renderToStaticMarkup(React.createElement<NonNullable<React.ComponentProps<typeof SecuritySettings>>>(SecuritySettings,{businessLayout:true,workspace:true,deliveryDeferred:true}));
 assert.match(html,/Change password/);
 assert.match(html,/autoComplete="current-password"/i);
 assert.match(html,/minLength="12"/);
 assert.match(html,/Authenticator and recovery/);
 assert.match(html,/disabled=""[^>]*>Send phone OTP/);
 assert.doesNotMatch(html,/class="v2-security-return"|<h1/);
});
