import type { MessageValues } from '@faji/web-ui/language';

type Translate = (text: string, values?: MessageValues) => string;
const units = {
  guest: ['{count} guest', '{count} guests'],
  ticket: ['{count} ticket', '{count} tickets'],
  item: ['{count} item', '{count} items'],
  place: ['{count} place', '{count} places'],
} as const;

/** Choose wording for the displayed count; leave the underlying quantity unchanged. */
export function quantityLabel(tr: Translate, count: number, unit: keyof typeof units) {
  return tr(units[unit][count === 1 ? 0 : 1], {count});
}

export function cartQuantityLabel(tr: Translate, itemCount: number, placeCount: number) {
  return tr('{items} from {places}', {
    items: quantityLabel(tr, itemCount, 'item'),
    places: quantityLabel(tr, placeCount, 'place'),
  });
}
