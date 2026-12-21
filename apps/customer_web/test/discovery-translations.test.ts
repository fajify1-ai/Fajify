import assert from 'node:assert/strict'
import { test } from 'node:test'
import discovery from '../webapp/locales/discoveryTranslations'

const placeholders = (message: string) =>
  Array.from(message.matchAll(/\{[a-zA-Z][a-zA-Z0-9_]*\}/g), result => result[0]).sort()

test('every discovery translation preserves interpolation tokens', () => {
  for (const [english, locales] of Object.entries(discovery)) {
    assert.equal(locales.length, 5, english)
    for (const localized of locales) {
      assert.ok(localized.trim(), english)
      assert.deepEqual(placeholders(localized), placeholders(english), english)
    }
  }
})

test('each locale has discovery and planning navigation copy', () => {
  for (const phrase of ['Recommended for you', 'Plan for me', 'Browse plans', 'What are you planning?']) {
    assert.ok(discovery[phrase].every(label => label !== phrase), phrase)
  }
})
