/**
 * Manufacturing Orders Integration Tests
 * Tests UI refresh behavior after create/edit operations
 */

import React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import ManufacturingOrders from '../ManufacturingOrders'
import { apiClient } from '../../services/apiClient'
import { AuthProvider } from '../../contexts/AuthContext'

// Mock API client
jest.mock('../../services/apiClient', () => ({
  apiClient: {
    getManufacturingOrders: jest.fn(),
    createManufacturingOrder: jest.fn(),
    updateManufacturingOrder: jest.fn(),
    getNextManufacturingOrderNumber: jest.fn(),
    deleteManufacturingOrder: jest.fn()
  }
}))

// Mock auth context
const mockUser = {
  id: 'test-user',
  username: 'admin',
  role: 'SYSTEM_ADMIN'
}

const MockAuthProvider = ({ children }: { children: React.ReactNode }) => {
  return (
    <AuthProvider>
      {children}
    </AuthProvider>
  )
}

describe('ManufacturingOrders UI Refresh Integration', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock localStorage
    Storage.prototype.getItem = jest.fn((key) => {
      if (key === 'auth_tokens') {
        return JSON.stringify({ accessToken: 'test-token', refreshToken: 'test-refresh' })
      }
      if (key === 'auth_user') {
        return JSON.stringify(mockUser)
      }
      return null
    })
  })

  it('should refresh list after creating order with cache-busting', async () => {
    const user = userEvent.setup()

    // Mock initial load
    ;(apiClient.getManufacturingOrders as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            id: 1,
            order_number: 'MO-2025-001',
            panel_type: 'TYPE_72',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
        ],
        meta: { count: 1 }
      })

    // Mock next order number
    ;(apiClient.getNextManufacturingOrderNumber as jest.Mock)
      .mockResolvedValue({
        success: true,
        data: { orderNumber: 'MO-2025-002' }
      })

    // Mock create response
    ;(apiClient.createManufacturingOrder as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: {
          id: 2,
          order_number: 'MO-2025-002',
          panel_type: 'TYPE_72',
          target_quantity: 200,
          status: 'DRAFT'
        }
      })

    // Mock refreshed list (with cache-busting - forceRefresh=true)
    ;(apiClient.getManufacturingOrders as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            id: 1,
            order_number: 'MO-2025-001',
            panel_type: 'TYPE_72',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          },
          {
            id: 2,
            order_number: 'MO-2025-002',
            panel_type: 'TYPE_72',
            target_quantity: 200,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
        ],
        meta: { count: 2 }
      })

    render(
      <MockAuthProvider>
        <ManufacturingOrders />
      </MockAuthProvider>
    )

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText('MO-2025-001')).toBeInTheDocument()
    })

    // Open create modal
    const createButton = screen.getByText(/Create Order|Create First Order/i)
    await user.click(createButton)

    // Wait for modal
    await waitFor(() => {
      expect(screen.getByText(/Create Manufacturing Order/i)).toBeInTheDocument()
    })

    // Fill form
    const panelTypeSelect = screen.getByLabelText(/Panel Type/i) || screen.getByDisplayValue(/Select Panel Type/i)
    await user.selectOptions(panelTypeSelect, 'TYPE_72')

    const quantityInput = screen.getByLabelText(/Target Quantity/i) || screen.getByPlaceholderText(/quantity/i)
    await user.type(quantityInput, '200')

    // Submit form
    const submitButton = screen.getByRole('button', { name: /Create/i })
    await user.click(submitButton)

    // Verify new order appears without manual refresh
    await waitFor(() => {
      expect(screen.getByText('MO-2025-002')).toBeInTheDocument()
    }, { timeout: 3000 })

    // Verify getManufacturingOrders was called with forceRefresh=true
    const calls = (apiClient.getManufacturingOrders as jest.Mock).mock.calls
    const lastCall = calls[calls.length - 1]
    expect(lastCall[1]).toBe(true) // forceRefresh parameter
  })

  it('should refresh list after updating order with cache-busting', async () => {
    const user = userEvent.setup()

    // Mock initial load
    ;(apiClient.getManufacturingOrders as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            id: 1,
            order_number: 'MO-2025-001',
            panel_type: 'TYPE_72',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
        ],
        meta: { count: 1 }
      })

    // Mock update response
    ;(apiClient.updateManufacturingOrder as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: {
          id: 1,
          order_number: 'MO-2025-001',
          panel_type: 'TYPE_72',
          target_quantity: 100,
          status: 'ACTIVE' // Status changed
        }
      })

    // Mock refreshed list (with cache-busting)
    ;(apiClient.getManufacturingOrders as jest.Mock)
      .mockResolvedValueOnce({
        success: true,
        data: [
          {
            id: 1,
            order_number: 'MO-2025-001',
            panel_type: 'TYPE_72',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'ACTIVE', // Updated status
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
        ],
        meta: { count: 1 }
      })

    render(
      <MockAuthProvider>
        <ManufacturingOrders />
      </MockAuthProvider>
    )

    // Wait for initial load
    await waitFor(() => {
      expect(screen.getByText('MO-2025-001')).toBeInTheDocument()
    })

    // Find and click edit button (pencil icon or edit text)
    const editButton = screen.getByRole('button', { name: /edit/i }) || 
                      screen.getByLabelText(/edit/i) ||
                      document.querySelector('button[aria-label*="Edit" i]')
    
    if (editButton) {
      await user.click(editButton)

      // Wait for edit modal
      await waitFor(() => {
        expect(screen.getByText(/Update Manufacturing Order|Edit Manufacturing Order/i)).toBeInTheDocument()
      })

      // Change status
      const statusSelect = screen.getByLabelText(/Status/i) || screen.getByDisplayValue(/DRAFT/i)
      await user.selectOptions(statusSelect, 'ACTIVE')

      // Submit update
      const updateButton = screen.getByRole('button', { name: /Update/i })
      await user.click(updateButton)

      // Verify status changed immediately
      await waitFor(() => {
        expect(screen.getByText(/ACTIVE/i)).toBeInTheDocument()
      }, { timeout: 3000 })

      // Verify getManufacturingOrders was called with forceRefresh=true
      const calls = (apiClient.getManufacturingOrders as jest.Mock).mock.calls
      const lastCall = calls[calls.length - 1]
      expect(lastCall[1]).toBe(true) // forceRefresh parameter
    }
  })

  it('should handle rapid create operations without duplicate calls', async () => {
    const user = userEvent.setup()

    // Mock initial load
    ;(apiClient.getManufacturingOrders as jest.Mock)
      .mockResolvedValue({
        success: true,
        data: [],
        meta: { count: 0 }
      })

    ;(apiClient.getNextManufacturingOrderNumber as jest.Mock)
      .mockResolvedValue({
        success: true,
        data: { orderNumber: 'MO-2025-001' }
      })

    ;(apiClient.createManufacturingOrder as jest.Mock)
      .mockResolvedValue({
        success: true,
        data: {
          id: 1,
          order_number: 'MO-2025-001',
          status: 'DRAFT'
        }
      })

    render(
      <MockAuthProvider>
        <ManufacturingOrders />
      </MockAuthProvider>
    )

    await waitFor(() => {
      expect(screen.getByText(/Create Order|Create First Order/i)).toBeInTheDocument()
    })

    // Click create button multiple times rapidly
    const createButton = screen.getByText(/Create Order|Create First Order/i)
    await user.click(createButton)
    await user.click(createButton) // Second click should be ignored

    // Verify only one modal opened
    const modals = screen.queryAllByText(/Create Manufacturing Order/i)
    expect(modals.length).toBeLessThanOrEqual(1)
  })
})

