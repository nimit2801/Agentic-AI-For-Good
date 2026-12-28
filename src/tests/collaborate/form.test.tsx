import { it, vi, expect, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import CuratorForm from '@/app/collaborate/CuratorForm'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it('shows real options, allows editing and waits for a second action before submitting', async () => {
  const slot = '2027-01-02T05:00:00.000Z'
  const api = vi
    .fn()
    .mockResolvedValueOnce({ ok: true, json: async () => ({ slots: [slot] }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ state: 'preview' }) })
  vi.stubGlobal('fetch', api)
  const old = HTMLElement.prototype.scrollIntoView
  HTMLElement.prototype.scrollIntoView = vi.fn()
  try {
    render(<CuratorForm live={false} />)
    const day = await screen.findByLabelText(/Date/)
    fireEvent.change(day, { target: { value: '2027-01-02' } })
    fireEvent.change(screen.getByLabelText(/Time \(IST\)/), { target: { value: slot } })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Example Guest' } })
    fireEvent.change(screen.getByLabelText(/Email/), { target: { value: 'guest@example.org' } })
    fireEvent.change(screen.getByLabelText(/like to record/), { target: { value: 'Testing agents' } })
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    fireEvent.click(screen.getByText('Review details'))
    expect(await screen.findByText(/10:30.*IST/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Edit details'))
    expect(screen.getByLabelText('Name')).toHaveValue('Example Guest')
    fireEvent.click(screen.getByText('Review details'))
    expect(api).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByText('Test confirmation'))
    expect(await screen.findByText(/Preview complete/)).toBeInTheDocument()
    const body = api.mock.calls[1][1].body
    expect(body.get('slot')).toBe(slot)
    expect(body.get('confirm')).toBe('yes')
    expect(body.has('consent')).toBe(false)
  } finally {
    HTMLElement.prototype.scrollIntoView = old
  }
})
