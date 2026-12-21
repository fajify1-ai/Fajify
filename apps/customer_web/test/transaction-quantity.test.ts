import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fillMessage, type MessageValues } from '@faji/web-ui/language';
import translations from '../webapp/locales/transactionTranslations';
import { cartQuantityLabel, quantityLabel } from '../webapp/locales/transactionQuantity';

const translator = (locale?: number) => (key: string, values?: MessageValues) =>
  fillMessage(locale === undefined ? key : translations[key]?.[locale] ?? key, values);

test('cart declines item and place quantities independently', () => {
  const tr = translator();
  assert.equal(cartQuantityLabel(tr, 1, 1), '1 item from 1 place');
  assert.equal(cartQuantityLabel(tr, 2, 1), '2 items from 1 place');
  assert.equal(cartQuantityLabel(tr, 3, 2), '3 items from 2 places');
});

test('reservation and ticket quantity labels agree with their counts', () => {
  const tr = translator();
  assert.equal(quantityLabel(tr, 1, 'guest'), '1 guest');
  assert.equal(quantityLabel(tr, 2, 'guest'), '2 guests');
  assert.equal(quantityLabel(tr, 1, 'ticket'), '1 ticket');
  assert.equal(quantityLabel(tr, 0, 'ticket'), '0 tickets');
  assert.equal(tr('Reservation fee for {guests}', { guests: quantityLabel(tr, 1, 'guest') }), 'Reservation fee for 1 guest');
});

test('transaction count units and sentence are translated in every supported locale', () => {
  const expected = [
    ['1 item from 1 place', '1 guest'],
    ['Ọjà 1 láti Ibi 1', 'Àlejò 1'],
    ['Ngwaahịa 1 site na Ebe 1', 'Onye ọbịa 1'],
    ['Kaya 1 daga Wuri 1', 'Baƙo 1'],
    ['1 article · 1 lieu', '1 personne'],
  ];
  expected.forEach(([cart, guest], i) => {
    const tr = translator(i);
    assert.equal(cartQuantityLabel(tr, 1, 1), cart);
    assert.equal(quantityLabel(tr, 1, 'guest'), guest);
    assert.doesNotMatch(tr('Reservation fee for {guests}', { guests: guest }), /\{\w+\}/);
  });
});
