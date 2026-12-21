import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import OrdersView, {waitsForOrderPayment} from '../connected/OrdersView';
import PickupVerifier from '../connected/PickupVerifier';

Object.assign(globalThis, { React });

test('ready customer orders show their contents and require pickup verification', () => {
  const order = {
    id: 'sample-order',
    status: 'ready',
    pickup_required: true,
    total_minor: '5000',
    currency: 'NGN',
    items: [{name: 'Lunch', quantity: 2, unit_price_minor: '2500'}],
  };
  const render = (canTransact: boolean) => renderToStaticMarkup(
    React.createElement(OrdersView, {
      branch: 'branch',
      resource: {data: [order], loading: false, error: '', reload: () => {}},
      canTransact,
    }),
  );
  assert.match(render(true), /Add order manually/);
  assert.match(render(true), /Scan QR to Verify Order Recipient/);
  assert.match(render(true), /Active 1.*New 0.*Preparing 0.*Ready 1.*Completed 0.*Cancelled 0/);
  assert.match(render(true), /Lunch/);
  assert.match(render(true), />Verify pickup</);
  assert.doesNotMatch(render(true), />Complete</);
  assert.doesNotMatch(render(false), />Verify pickup</);
});

test('empty pickup queue gives staff a next step without opening the camera', () => {
  const html = renderToStaticMarkup(React.createElement(PickupVerifier, {
    branch: 'branch', orders: [], initial: '', close: () => {}, done: () => {},
  }));
  assert.match(html, /Mark an order ready first/);
  assert.doesNotMatch(html, /<video|Verify and complete/);
});


test('pending payment disables progress but leaves paid orders and counter sales actionable',()=>{
 const data=[{id:'pending-order',status:'placed',payment_state:'pending',pickup_required:true},{id:'paid-order',status:'placed',payment_state:'simulated_paid',pickup_required:true},{id:'counter-order',status:'placed',payment_state:null}];
 const html=renderToStaticMarkup(React.createElement(OrdersView,{branch:'branch',resource:{data,loading:false,error:'',reload(){}},canTransact:true}));
 assert.match(html,/Payment pending · Wait for confirmation/);
 assert.equal((html.match(/<button class="order-primary" disabled="" aria-describedby="order-payment-pending-order">Accept<\/button>/g)??[]).length,1);
 assert.equal((html.match(/<button class="order-primary">Accept<\/button>/g)??[]).length,2);
 assert.equal(waitsForOrderPayment('failed'),true);
 assert.equal(waitsForOrderPayment('cancelled'),true);
 assert.equal(waitsForOrderPayment('paid'),false);
 assert.equal(waitsForOrderPayment(null),false);
 assert.equal(waitsForOrderPayment(undefined),false);
});
