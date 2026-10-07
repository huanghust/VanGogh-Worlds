import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fetchRequestHandler } from '@trpc/server/adapters/fetch'
import { z } from 'zod'
import { createRouter } from './middleware'
import type { IssueReportInput } from '../contracts/support'

let folder: string
beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'wheatfield-report-api-'))
  vi.stubEnv('SUPPORT_DATA_DIR', folder)
  vi.resetModules()
})
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await rm(folder, { recursive: true, force: true })
})
const sample: IssueReportInput = {
  language: 'en', map: 'crowfield', title: 'Automated report delivery check',
  description: 'This is a delivery test in a temporary inbox, not a public issue.',
  steps: 'Open the report form, fill in the fields, and press Send report.',
  expected: 'The server should acknowledge the submission after saving it.', device: 'Automated test browser',
}
const receiptSchema = z.object({ id: z.string().uuid(), receivedAt: z.string().datetime(), duplicate: z.boolean() })
async function setup() {
  const { supportRouter } = await import('./support')
  const { supportStore } = await import('./supportStore')
  const router = createRouter({ support: supportRouter })
  async function request(procedure: 'report' | 'list', input = sample) {
    const req = new Request(`http://localhost/api/trpc/support.${procedure}`, procedure === 'report' ? {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ json: input }),
    } : undefined)
    const response = await fetchRequestHandler({ endpoint: '/api/trpc', req, router, createContext: async () => ({ req, resHeaders: new Headers() }) })
    const body = await response.json() as { result?: { data: { json: unknown } } }
    return { status: response.status, body }
  }
  return { request, supportStore }
}

it('acknowledges an HTTP report only after it reaches the private inbox', async () => {
  const { request, supportStore } = await setup()
  const response = await request('report')
  expect(response.status).toBe(200)
  const receipt = receiptSchema.parse(response.body.result?.data.json)
  const saved = (await supportStore.read()).reports[0]
  expect(receipt).toEqual({ id: saved.id, receivedAt: saved.createdAt, duplicate: false })
  expect(saved.status).toBe('pending')
  const published = await request('list')
  expect(published.body.result?.data.json).toEqual({ issues: [] })
  expect(JSON.stringify(published.body)).not.toContain(sample.description)
})

it('returns the same original receipt for an already-reviewed duplicate', async () => {
  const { request, supportStore } = await setup()
  const original = receiptSchema.parse((await request('report')).body.result?.data.json)
  await supportStore.review(original.id, 'reject')
  const repeated = receiptSchema.parse((await request('report')).body.result?.data.json)
  expect(repeated).toEqual({ ...original, duplicate: true })
  expect((await supportStore.read()).reports).toHaveLength(1)
})

it('rejects junk and does not save or acknowledge it as received', async () => {
  const { request, supportStore } = await setup()
  const result = await request('report', { ...sample, description: 'asdfasdfasdfasdfasdf' })
  expect(result.status).toBe(400)
  expect(result.body.result).toBeUndefined()
  expect((await supportStore.read()).reports).toEqual([])
})

it('reports a storage failure instead of returning a success receipt', async () => {
  const { request, supportStore } = await setup()
  vi.spyOn(supportStore, 'submit').mockRejectedValueOnce(new Error('disk unavailable'))
  const result = await request('report')
  expect(result.status).toBe(500)
  expect(result.body.result).toBeUndefined()
  expect((await supportStore.read()).reports).toEqual([])
})
