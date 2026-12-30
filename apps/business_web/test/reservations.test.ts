import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReservationsView from '../connected/ReservationsView';
Object.assign(globalThis, { React });

test('calendar groups guests by Lagos date and distinguishes bookings from occupied seats', () => {
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Lagos',
  }).format(new Date());
  const start = new Date(Date.parse(today + 'T00:15:00+01:00')).toISOString();
  const shared = { loading: false, error: '', reload: () => {} };
  const slots = {
    ...shared,
    data: [
      {
        id: 'first',
        active: true,
        capacity: 5,
        reserved: 3,
        starts_at: start,
        catalogue_id: 'menu',
      },
      {
        id: 'second',
        active: true,
        capacity: 5,
        reserved: 4,
        starts_at: start,
      },
      {
        id: 'closed',
        active: false,
        capacity: 50,
        reserved: 0,
        starts_at: start,
      },
    ],
  };
  const reservations = {
    ...shared,
    data: [
      {
        id: 'booking',
        availability_id: 'first',
        status: 'confirmed',
        guest_name: 'Amara & Chidi',
        guests: 3,
      },
    ],
  };
  const html = renderToStaticMarkup(
    React.createElement(ReservationsView, {
      reservations,
      slots,
      catalogue: [{ id: 'menu', name: 'Lunch' }],
      branch: 'test',
      onCheckIn: () => {},
    }),
  );
  assert.match(html, /Scan guest QR to check in/);
  assert.match(html, /aria-expanded="false" aria-controls="day-bookings"/);
  assert.match(html, /View 1 reservation/);
  assert.match(html, /data-load="filling"/);
  assert.match(html, /7 of 10 reserved/);
  assert.match(html, /Amara &amp; Chidi/);
  assert.match(html, /Lunch/);
  assert.match(html, />Check in</);
  assert.doesNotMatch(html, /Mark done|Pre-order details unavailable/);
});

test('a future paid reservation explains the admission window instead of offering a premature check-in',(t)=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-29T12:00:00Z')});
 const start='2026-12-29T16:00:00Z',end='2026-12-29T17:00:00Z';
 const shared={loading:false,error:'',reload(){}};
 const future=[{id:'r',availability_id:'s',status:'confirmed',guest_name:'Future guest',paid:true}];
 const html=renderToStaticMarkup(React.createElement(ReservationsView,{
  reservations:{...shared,data:future},
  slots:{...shared,data:[{id:'s',starts_at:start,ends_at:end,active:true,capacity:4,reserved:1},{id:'broken',starts_at:'not-a-date',active:true}]},
  catalogue:[],branch:'test',onCheckIn(){},
 }));
 assert.match(html,/Future guest/);
 assert.match(html,/Check-in opens 30 minutes before the reservation/);
 assert.doesNotMatch(html,/>Check in<|RangeError|Invalid Date/);
});
