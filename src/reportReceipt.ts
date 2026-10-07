import { z } from 'zod'

const KEY = 'wheatfield-report-receipt'
const receiptSchema = z.object({ id: z.string().uuid(), receivedAt: z.string().datetime() })
export type ReportReceipt = z.infer<typeof receiptSchema>
type ReceiptStorage = Pick<Storage, 'getItem' | 'setItem'>

export function readReportReceipt(storage?: ReceiptStorage): ReportReceipt | null {
  try {
    const value = JSON.parse((storage ?? localStorage).getItem(KEY) ?? 'null')
    const receipt = receiptSchema.safeParse(value)
    return receipt.success ? receipt.data : null
  } catch { return null }
}

// Only call after the server confirms the write. Keep the reference and date,
// never report text or device details, on a shared browser.
export function saveReportReceipt(receipt: ReportReceipt, storage?: ReceiptStorage): boolean {
  try {
    const clean = receiptSchema.parse(receipt)
    ;(storage ?? localStorage).setItem(KEY, JSON.stringify(clean))
    return true
  } catch { return false }
}

export function dismissReportReceipt(storage?: ReceiptStorage): void {
  try { (storage ?? localStorage).setItem(KEY, 'null') } catch { /* Still hide it for this visit. */ }
}
