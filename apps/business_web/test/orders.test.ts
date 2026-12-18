import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import OrdersView from '../connected/OrdersView';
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
