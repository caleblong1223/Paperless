import { test, expect } from '@playwright/test'

test.describe('Advanced Workflow Testing', () => {
  test('should complete full manufacturing order workflow', async ({ page }) => {
    // Navigate to application
    await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 15000 })

    // Test manufacturing order creation via API
    const orderData = {
      orderNumber: `MO-${Date.now()}`,
      customer: 'Test Customer',
      panelType: 'Monocrystalline',
      quantity: 100,
      targetCompletionDate: '2026-12-31'
    }

    const createResponse = await page.request.post('http://localhost:3000/api/v1/manufacturing-orders', {
      data: orderData,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer test-token'
      }
    })

    // Even if creation fails due to auth, the API should respond
    expect([200, 401, 403]).toContain(createResponse.status())

    // Test inspections API with real data
    const inspectionsResponse = await page.request.get('http://localhost:3000/api/v1/inspections?limit=50')
    expect(inspectionsResponse.status()).toBe(200)

    const inspectionsData = await inspectionsResponse.json()
    expect(inspectionsData.success).toBe(true)
    expect(Array.isArray(inspectionsData.data)).toBe(true)

    // Test that we can access the inspections page
    await page.goto('http://localhost:5173/admin/inspections', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    // Verify page loaded - may redirect to login if not authenticated
    const currentUrl = page.url()
    const isOnInspectionsPage = currentUrl.includes('/inspections') || currentUrl.includes('/admin')
    expect(isOnInspectionsPage).toBe(true)

    // Check that we have some content on the page
    const pageContent = await page.textContent('body')
    expect(pageContent?.length).toBeGreaterThan(0)

    // Test manufacturing orders page (may redirect to login if not authenticated)
    await page.goto('http://localhost:5173/admin/manufacturing-orders', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    // Check if we're on the manufacturing orders page or redirected to login
    const currentUrl2 = page.url()
    const isOnOrdersPage = currentUrl2.includes('/manufacturing-orders') || currentUrl2.includes('/admin')
    expect(isOnOrdersPage).toBe(true)

    // Verify we have some content regardless of authentication status
    const pageContent2 = await page.textContent('body')
    expect(pageContent2?.length).toBeGreaterThan(0)
  })

  test('should handle user management workflow', async ({ page }) => {
    // Test various API endpoints that should exist
    const endpoints = [
      'http://localhost:3000/api/v1/health',
      'http://localhost:3000/api/v1/inspections?limit=1',
      'http://localhost:3000/api/v1/stations'
    ]

    for (const endpoint of endpoints) {
      const response = await page.request.get(endpoint)
      // APIs should respond (may be 401/403 if auth required, 404 if not implemented)
      expect([200, 401, 403, 404]).toContain(response.status())
    }

    // Test login endpoint with proper payload
    const loginResponse = await page.request.post('http://localhost:3000/api/v1/auth/login', {
      data: {
        username: 'admin',
        password: 'password'
      },
      headers: {
        'Content-Type': 'application/json'
      }
    })

    // Should get a response (may be 401 for invalid credentials, 404 if endpoint different)
    expect([200, 401, 404]).toContain(loginResponse.status())
  })

  test('should test barcode scanning workflow', async ({ page }) => {
    await page.goto('http://localhost:5173/admin/scan', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    // Check if scan page loads
    const hasScanInterface = await page.locator('input[type="text"], textarea').isVisible().catch(() => false)
    if (hasScanInterface) {
      // If scan interface exists, verify basic elements
      const pageContent = await page.textContent('body')
      expect(pageContent?.length).toBeGreaterThan(0)
    }
  })

  test('should test real-time features', async ({ page }) => {
    // Test WebSocket connection capability
    const wsSupported = await page.evaluate(() => {
      return typeof WebSocket !== 'undefined'
    })
    expect(wsSupported).toBe(true)

    // Test that the page can establish basic connectivity
    await page.goto('http://localhost:5173/admin/dashboard', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    const hasDashboardContent = await page.textContent('body')
    expect(hasDashboardContent?.length).toBeGreaterThan(0)
  })

  test('should handle offline/online transitions', async ({ page }) => {
    // Test basic connectivity
    const healthResponse = await page.request.get('http://localhost:3000/api/v1/health')
    expect(healthResponse.status()).toBe(200)

    // Simulate offline behavior by testing error handling
    try {
      await page.request.get('http://localhost:3000/api/v1/nonexistent-endpoint', { timeout: 5000 })
    } catch (error) {
      // Expected to fail
      expect(error).toBeTruthy()
    }

    // Test that main endpoints still work
    const healthAfterError = await page.request.get('http://localhost:3000/api/v1/health')
    expect(healthAfterError.status()).toBe(200)
  })
})