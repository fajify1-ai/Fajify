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
 assert.match(signUp,/Full name[\s\S]*Phone number[\s\S]*Email address[\s\S]*Password[\s\S]*Confirm password[\s\S]*Terms and Conditions/);
 assert.match(signUp,/minLength="12"/);
 assert.match(signUp,/v2-auth-terms[\s\S]*<button type="button">Terms and Conditions<\/button>[\s\S]*Privacy Policy/);
 assert.match(signUp,/v2-auth-policy[\s\S]*<svg[\s\S]*Publishing, bookings and payouts stay locked/);
 const businessRecovery=renderToStaticMarkup(createElement(AuthForm,{mode:'recover',audience:'business'}));
 assert.doesNotMatch(businessRecovery,/<nav|Phone sign-in|Phone recovery|Google/);
 assert.doesNotMatch(signUp,/National Identification Number|<nav|<select/);
});

import {BusinessPolicyPage} from '@faji/web-auth/businessPolicy';
import BusinessRecovery from '../connected/BusinessRecovery';
test('prototype policy screens keep their explicit draft designation and distinct sections',()=>{
 for(const policy of ['terms','privacy'] as const){
  const html=renderToStaticMarkup(createElement(BusinessPolicyPage,{policy,onClose(){}}));
  assert.match(html,/<dialog/);assert.match(html,/Draft summary for the prototype/);
  assert.equal((html.match(/<article>/g)??[]).length,6);
  assert.match(html,policy==='terms'?/Refunds/:/Keeping it safe/);
 }
});
test('unified recovery matches the workflow shape without sending an unavailable code',()=>{
 const html=renderToStaticMarkup(createElement(BusinessRecovery,{}));
 assert.match(html,/Reset your password/);assert.match(html,/Send me a code/);assert.match(html,/Save new password/);
 assert.equal((html.match(/<button type="button"[^>]*disabled/g)??[]).length,2);
 assert.doesNotMatch(html,/<form|All experiences|<nav/);
 assert.equal((html.match(/<input\b/g)??[]).length,3);
 assert.doesNotMatch(html,/<input[^>]*disabled/);
});

test('connected business recovery retains all three fields and existing buttons, using email and a real recovery token',()=>{
 const html=renderToStaticMarkup(createElement(BusinessRecovery,{enabled:true}));
 assert.match(html,/Reset your password/);
 assert.match(html,/Send me a code/);assert.match(html,/Save new password/);
 assert.match(html,/type="email"/);assert.match(html,/Recovery code from email/);
 assert.equal((html.match(/<input\b/g)??[]).length,3);
 assert.equal((html.match(/<button type="button"[^>]*disabled/g)??[]).length,0);
 assert.doesNotMatch(html,/<nav|All experiences|6-digit code|Phone or email/);
});
