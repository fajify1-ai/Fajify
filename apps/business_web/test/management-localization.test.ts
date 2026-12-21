import assert from 'node:assert/strict';
import test from 'node:test';
import messages from '../connected/businessManagementTranslations';

test('Business management translations have four complete locales and preserve replacement fields', () => {
  const fields = (copy: string) => (copy.match(/\{[A-Za-z][A-Za-z0-9_]*\}/g) ?? []).sort();
  for (const [english, localizations] of Object.entries(messages)) {
    assert.equal(localizations.length, 4, english);
    for (const localized of localizations) {
      assert.ok(localized.trim(), english);
      assert.deepEqual(fields(localized), fields(english), english);
    }
  }
});

test('Business management lookup includes key workflow and location controls', () => {
  for (const copy of [
    'Manage branches', 'Save draft', 'Confirm business location', 'Open interactive map',
    'Grant access', 'Mark all as read', 'Submit identity verification', '+ Add interval',
    'Request settlement account review', 'Gallery photos', 'Conversation',
  ]) {
    assert.ok(messages[copy]?.every(Boolean), copy);
  }
});
