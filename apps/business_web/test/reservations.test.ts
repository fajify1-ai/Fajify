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
  assert.match(html, /Scan Guest QR — Check-in/);
  assert.match(html, /aria-expanded="false" aria-controls="day-bookings"/);
  assert.match(html, /View 1 reservation/);
  assert.match(html, /data-load="filling"/);
  assert.match(html, /7 of 10 reserved/);
  assert.match(html, /Amara &amp; Chidi/);
  assert.match(html, /Lunch/);
  assert.match(html, />Check in</);
  assert.doesNotMatch(html, /Mark done|Pre-order details unavailable/);
});
