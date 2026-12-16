import { expect, test, vi } from 'vitest'
vi.mock('../store/useStore.js', () => ({ useStore: () => null }))
vi.mock('../lib/i18n.js', () => ({ t: s => s }))
import { resolveErrorMessage } from './SyncConflictDialog.jsx'

test('each resolve failure gets its own message instead of always blaming the connection', () => {
  expect(resolveErrorMessage({ code: 'SESSION_EXPIRED' })).toMatch(/session has expired/)
  expect(resolveErrorMessage({ code: 'STORAGE_FULL' })).toMatch(/no storage space/)
  expect(resolveErrorMessage({ code: 'SERVER_ERROR' })).toMatch(/server could not/)
  expect(resolveErrorMessage({ code: 'OFFLINE' })).toMatch(/Check your connection/)
  expect(resolveErrorMessage(new Error('x'))).toMatch(/Check your connection/)
})
