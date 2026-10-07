import { expect, it } from 'vitest'
import { dismissReportReceipt, readReportReceipt, saveReportReceipt } from './reportReceipt'
const receipt = { id: '590a7810-4a79-4e1d-b3d1-b0d454607a10', receivedAt: '2026-09-29T12:00:00.000Z' }
function storage() {
  let value: string | null = null
  return { getItem: () => value, setItem: (_key: string, next: string) => { value = next } }
}
it('keeps a receipt across reopening Support without storing report text', () => {
  const browser = storage()
  expect(readReportReceipt(browser)).toBeNull()
  expect(saveReportReceipt({ ...receipt, description: 'Private report text' } as typeof receipt, browser)).toBe(true)
  expect(readReportReceipt(browser)).toEqual(receipt)
  expect(browser.getItem()).not.toContain('Private report text')
  dismissReportReceipt(browser)
  expect(readReportReceipt(browser)).toBeNull()
})
it('does not turn missing, malformed, or unavailable storage into a receipt', () => {
  const browser = storage()
  browser.setItem('', '{broken')
  expect(readReportReceipt(browser)).toBeNull()
  expect(saveReportReceipt({ id: 'not-a-receipt', receivedAt: 'today' }, browser)).toBe(false)
  const blocked = { getItem: () => { throw Error('blocked') }, setItem: () => { throw Error('blocked') } }
  expect(readReportReceipt(blocked)).toBeNull()
  expect(saveReportReceipt(receipt, blocked)).toBe(false)
})
