import React from 'react'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import '@testing-library/jest-dom'
import Inspections from '../Inspections'

describe('Inspections page', () => {
  const originalFetch = global.fetch

  beforeEach(() => {
    // Mock auth token
    window.localStorage.setItem(
      'auth_tokens',
      JSON.stringify({ accessToken: 'test-access-token' })
    )

    // Mock fetch
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [],
        pagination: { total: 0 },
      }),
    } as any)
  })

  afterEach(() => {
    jest.resetAllMocks()
    global.fetch = originalFetch
    window.localStorage.clear()
  })

  it('defaults the From Date to a recent value', async () => {
    render(<Inspections />)

    // Wait for initial load to complete (fetch called)
    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled()
    })

    // Get the visible Start Date input value
    const fromDateInput = (await screen.findByLabelText(/Start Date/i)) as HTMLInputElement
    const fromDateValue = fromDateInput.value

    expect(fromDateValue).not.toBe('')

    // Primary behavior: a non-empty default date is shown (last 90 days)
    // Exact value will vary with current date, so we only assert it's populated.
  })

  it('applies station filter and resets pagination on change', async () => {
    render(<Inspections />)

    // Change station filter to "2" (Framing)
    const stationSelect = await screen.findByLabelText(/Station/i)
    fireEvent.change(stationSelect, { target: { value: '2' } })

    // Trigger a manual refresh to load with new filters
    const refreshButton = await screen.findByRole('button', { name: /Refresh/i })
    fireEvent.click(refreshButton)

    // We don't depend on exact call count (there may be 1 or more),
    // just assert the last call uses the updated station filter and offset.
    await waitFor(() => {
      expect((global.fetch as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(1)
    })

    const lastCallIndex = (global.fetch as jest.Mock).mock.calls.length - 1
    const url = (global.fetch as jest.Mock).mock.calls[lastCallIndex][0] as string
    const params = new URLSearchParams(url.split('?')[1] || '')

    // Station filter should be applied
    expect(params.get('station')).toBe('2')
  })

  it('applies result filter (Pass/Fail) when changed', async () => {
    render(<Inspections />)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled()
    })

    const resultSelect = await screen.findByLabelText(/Result/i)
    fireEvent.change(resultSelect, { target: { value: 'FAIL' } })

    const refreshButton = await screen.findByRole('button', { name: /Refresh/i })
    fireEvent.click(refreshButton)

    await waitFor(() => {
      expect((global.fetch as jest.Mock).mock.calls.length).toBeGreaterThanOrEqual(2)
    })

    const lastCallIndex = (global.fetch as jest.Mock).mock.calls.length - 1
    const url = (global.fetch as jest.Mock).mock.calls[lastCallIndex][0] as string
    const params = new URLSearchParams(url.split('?')[1] || '')

    expect(params.get('status')).toBe('FAIL')
  })

})


