import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
const {createElement}=React;
// The shared package is transformed as classic JSX by the standalone Node runner.
Object.assign(globalThis,{React});
import {renderToStaticMarkup} from 'react-dom/server';
import {AuthForm} from '@faji/web-auth/form';
test('registration and recovery render accessible required credentials without a demo bypass',()=>{
 const registration=renderToStaticMarkup(createElement(AuthForm,{mode:'register'}));
 assert.match(registration,/autocomplete="new-password"/i);assert.match(registration,/minLength="12"/i);assert.match(registration,/<label>Email/);assert.match(registration,/Confirm password/);assert.match(registration,/name="confirmPassword"/);assert.match(registration,/required/);assert.match(registration,/Terms &amp; Conditions/i);assert.doesNotMatch(registration,/demo|sample account/i);
 assert.match(registration,/aria-label="Show password"/);
 assert.match(registration,/aria-label="Show confirmation password"/);
 assert.equal((registration.match(/<svg aria-hidden="true" width="21"/g)??[]).length,2);
 const recovery=renderToStaticMarkup(createElement(AuthForm,{mode:'recover'}));assert.match(recovery,/Recover your account/);assert.doesNotMatch(recovery,/name="password"/);
});

test('Business auth follows the reference without the generic account navigation or dummy credentials',()=>{
 const login=renderToStaticMarkup(createElement(AuthForm,{mode:'login',audience:'business'}));
 assert.match(login,/Log in to manage your bookings, tickets and payouts/);
 assert.match(login,/Forgotten password\?/);assert.match(login,/Create an account/);
 assert.doesNotMatch(login,/<nav|Remember me|<select/);
 assert.match(login,/Google, coming soon/);assert.match(login,/Apple, coming soon/);
 const signUp=renderToStaticMarkup(createElement(AuthForm,{mode:'register',audience:'business'}));
 assert.match(signUp,/Create your business account/);
 assert.match(signUp,/Full name[\s\S]*Phone number[\s\S]*Email address[\s\S]*Password[\s\S]*Confirm password[\s\S]*Terms &amp; Conditions/);
 assert.match(signUp,/minLength="12"/);
 assert.doesNotMatch(signUp,/National Identification Number|<nav|<select/);
});
