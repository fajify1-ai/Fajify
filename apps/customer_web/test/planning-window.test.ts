import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lagosSlot, planningWindow } from '../webapp/planning-window'

test('planning stays on the Lagos calendar at UTC midnight boundaries', () => {
  const now = Date.parse('2026-12-20T23:30:00Z')
  assert.deepEqual(planningWindow('Today', 'Morning', now), {
    startsAfter:'2026-12-21T05:00:00.000Z', startsBefore:'2026-12-21T11:00:00.000Z'
  })
  assert.equal(planningWindow('Tomorrow','Night',now)?.startsAfter,'2026-12-22T20:00:00.000Z')
  assert.equal(planningWindow('This Weekend','Morning',now)?.startsAfter,'2026-12-26T05:00:00.000Z')
})
test('planning accepts the remainder of a period and rejects elapsed periods', () => {
  const now=Date.parse('2026-12-21T12:34:00Z')
  assert.equal(planningWindow('Today','Morning',now),null)
  assert.deepEqual(planningWindow('Today','Afternoon',now), {
    startsAfter:'2026-12-21T12:35:00.000Z', startsBefore:'2026-12-21T15:00:00.000Z'
  })
  assert.equal(planningWindow('Wed, 23 Dec 2026','Evening',now)?.startsBefore, '2026-12-23T20:00:00.000Z')
})
test('exact Browse Plans time is parsed as Lagos wall time', () => {
  assert.equal(lagosSlot('2026-12-23T16:15'), '2026-12-23T15:15:00.000Z')
  assert.equal(lagosSlot('2026-02-31T16:15'), null)
})
