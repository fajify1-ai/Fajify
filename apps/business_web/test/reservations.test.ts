import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ReservationsView from '../connected/ReservationsView';
Object.assign(globalThis, { React });

test('calendar groups guests by Lagos date and distinguishes bookings from occupied seats', (t) => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-28T11:00:00Z')});
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Africa/Lagos',
  }).format(new Date());
  const start = new Date(Date.parse(today + 'T12:15:00+01:00')).toISOString();
  const end = new Date(Date.parse(today + 'T13:15:00+01:00')).toISOString();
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
        ends_at: end,
        catalogue_id: 'menu',
      },
      {
        id: 'second',
        active: true,
        capacity: 5,
        reserved: 4,
        starts_at: start,
        ends_at: end,
      },
      {
        id: 'closed',
        active: false,
        capacity: 50,
        reserved: 0,
        starts_at: start,
        ends_at: end,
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
      catalogue: [{ id: 'menu', name: 'Lunch',published:true }],
      canManage:true,onSetup(){},
      branch: 'test',
      onCheckIn: () => {},
    }),
  );
  assert.match(html, /Scan guest QR to check in/);
  assert.doesNotMatch(html, /day-bookings|View 1 reservation/);
  const positions=['v2-calendar-setup','reservation-checkin','reservation-tabs','month-card','v2-day-summary','v2-calendar-availability','v2-calendar-upcoming'].map(name=>html.indexOf(name));
  assert.ok(positions.every((pos,i)=>pos>=0&&(i===0||pos>positions[i-1])));
  assert.match(html,/Take bookings on this day/);
  assert.match(html,/role="switch"/);
  assert.match(html,/Upcoming reservations/);
  assert.match(html, /data-load="filling"/);
  assert.match(html, /7 of 10 reserved/);
  assert.doesNotMatch(html, /<small>7\/10<\/small>/);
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

test('closing a booked time preserves committed seats and removes only unbookable free capacity',(t)=>{
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-28T11:00:00Z')});
  const shared={loading:false,error:'',reload(){}};
  const start='2026-12-28T11:15:00Z',end='2026-12-28T13:00:00Z';
  const rows=[{id:'r',availability_id:'closed',status:'confirmed',guest_name:'Ada',guests:4}];
  const html=renderToStaticMarkup(React.createElement(ReservationsView,{
    reservations:{...shared,data:rows},
    slots:{...shared,data:[{id:'open',starts_at:start,ends_at:end,active:true,capacity:10,reserved:2},{id:'closed',starts_at:start,ends_at:end,active:false,capacity:10,reserved:4}]},
    catalogue:[],branch:'test',canManage:true,onCheckIn(){}
  }));
  assert.match(html,/6 of 14 reserved/);assert.match(html,/aria-checked="false"/);assert.match(html,/Ada/);
});
