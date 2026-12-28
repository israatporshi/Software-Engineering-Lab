import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, expect, test, vi } from 'vitest'
import ComplaintComposer from './ComplaintComposer'
import api from '../services/api'

vi.mock('../services/api', () => ({
  default: { post: vi.fn(), get: vi.fn().mockResolvedValue({ data: { regional: false } }) },
  getApiErrorMessage: vi.fn(),
}))

let root
afterEach(async () => {
  await act(async () => root.unmount())
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

async function enterComplaint() {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  const host = document.createElement('div')
  root = createRoot(host)
  const user = { role_name: 'Citizen', cookieSession: true }
  await act(async () => root.render(<ComplaintComposer user={user} />))
  const field = host.querySelector('textarea')
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set
  await act(async () => {
    setter.call(field, 'মিরপুরে পানি নেই')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const submit = () => act(async () => host.querySelector('form').dispatchEvent(
    new Event('submit', { bubbles: true, cancelable: true }),
  ))
  return { host, submit }
}

test('submission keeps the server decision visible until the next complaint', async () => {
  const { host, submit } = await enterComplaint()
  const analysis = {
    category: 'WATER_SUPPLY',
    departmentName: 'Water Supply Department',
    confidence: 0.9,
    retrieval: [],
  }
  api.post.mockResolvedValueOnce({ data: { analysis } })
  await submit()
  expect(host.textContent).toContain('Water Supply Department')
  const complaint = {
    analysis: { ...analysis, needsHumanReview: true },
    trackingNumber: 'VD123',
    status: 'NEEDS_REVIEW',
  }
  api.post.mockResolvedValueOnce({ data: { data: { complaint } } })
  await submit()
  expect(host.textContent).toContain('Pending human review')
  expect(host.textContent).toContain('VD123')
  expect(host.textContent).toContain('Water Supply Department')
  await act(async () => host.querySelector('[role="status"] button').click())
  expect(host.querySelector('textarea').value).toBe('')
})

test('missing analysis keeps the original text and explains the failure', async () => {
  const { host, submit } = await enterComplaint()
  api.post.mockResolvedValueOnce({ data: {} })
  await submit()
  expect(host.querySelector('[role="alert"]').textContent).toContain('বিশ্লেষণের ফল পাওয়া যায়নি')
  expect(host.querySelector('textarea').value).toBe('মিরপুরে পানি নেই')
})
