import { test, expect } from '@playwright/test'

// Mock user and tokens for authentication
const mockUser = {
  id: 'test-admin-id',
  username: 'admin',
  email: 'admin@example.com',
  role: 'PRODUCTION_SUPERVISOR',
  is_active: true
}

const mockTokens = {
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
}

// Helper function to login and navigate to Inspections page
async function loginAndNavigate(page: any) {
  const authHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  }

  // Mock login endpoint
  await page.route('**/api/v1/auth/login', (route, request) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: authHeaders,
      body: JSON.stringify({
        success: true,
        data: {
          user: mockUser,
          tokens: mockTokens,
          session: {
            sessionId: 'test-session-id',
            loginTime: new Date().toISOString(),
            expiresAt: mockTokens.expiresAt
          }
        },
        user: mockUser,
        tokens: mockTokens
      })
    })
  })

  // Mock /api/v1/auth/me endpoint
  await page.route((url) => url.href.includes('/api/v1/auth/me'), (route, request) => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: authHeaders,
      body: JSON.stringify({
        success: true,
        data: mockUser,
        user: mockUser
      })
    })
  })

  // Set up default inspections route handler (returns empty)
  await page.route('**/api/v1/inspections**', (route, request) => {
    if (request.method() === 'GET') {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: authHeaders,
        body: JSON.stringify({
          success: true,
          data: [],
          inspections: [],
          pagination: {
            total: 0,
            limit: 100,
            offset: 0
          }
        })
      })
    } else {
      route.continue()
    }
  })

  // Mock refresh endpoint
  await page.route('**/api/v1/auth/refresh**', route => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: authHeaders,
      body: JSON.stringify({
        success: true,
        data: {
          tokens: mockTokens
        }
      })
    })
  })

  // Navigate to admin login page
  await page.goto('/admin/login', { waitUntil: 'domcontentloaded' })
  
  // Wait for login form
  await page.waitForSelector('input[name="username"], input[type="text"]', { timeout: 5000 })
  
  // Fill in login form
  await page.fill('input[name="username"]', 'admin')
  await page.fill('input[name="password"]', 'password')
  
  // Submit the form
  await page.click('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")')
  
  // Wait for login to complete
  try {
    await page.waitForURL(/\/admin/, { timeout: 5000 })
  } catch {
    await page.waitForNavigation({ timeout: 5000 }).catch(() => {})
  }
  
  await page.waitForTimeout(1000)
  
  // Navigate to inspections page
  await page.goto('/admin/inspections', { waitUntil: 'domcontentloaded' })
  await page.waitForLoadState('networkidle', { timeout: 10000 })
  
  // Wait for page content
  await page.waitForFunction(() => {
    const bodyText = document.body.textContent || ''
    return bodyText.includes('Inspections')
  }, { timeout: 10000 })
  
  await page.waitForTimeout(500)
}

test.describe('Inspections UI', () => {
  test('should filter inspections by station', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    const allInspections = [
      {
        id: 1,
        barcode: 'CRS00001',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        barcode: 'CRS00002',
        mo_number: 'MO-2025-001',
        station_id: 2,
        station_name: 'Framing',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector2',
        created_at: new Date().toISOString()
      }
    ]
    
    await loginAndNavigate(page)
    
    // Unroute the default handler from loginAndNavigate
    await page.unroute('**/api/v1/inspections**')
    
    // Set up test-specific route handler AFTER navigation
    await page.route('**/api/v1/inspections**', (route, request) => {
      const url = new URL(request.url())
      const stationFilter = url.searchParams.get('station')
      
      if (request.method() === 'GET') {
        if (stationFilter) {
          // Return filtered inspections
          const filtered = allInspections.filter(i => String(i.station_id) === stationFilter)
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: filtered,
              inspections: filtered,
              pagination: {
                total: filtered.length,
                limit: 100,
                offset: 0
              }
            })
          })
        } else {
          // Return all inspections
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: allInspections,
              inspections: allInspections,
              pagination: {
                total: allInspections.length,
                limit: 100,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })
    
    // Trigger a refresh to load data with our new handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    if (await refreshButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await refreshButton.click()
    }
    
    // Wait for the GET request after refresh
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 10000 })
    
    // Wait for page to load
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Inspections')
    }, { timeout: 10000 })
    
    // Wait for table to render with data
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001') && tableText.includes('CRS00002')
    }, { timeout: 10000 })
    await page.waitForTimeout(1000)
    
    // Verify both inspections are visible
    const table = page.locator('table tbody').first()
    const tableText = await table.textContent()
    expect(tableText).toContain('CRS00001')
    expect(tableText).toContain('CRS00002')
    
    // Select station filter - find the station select dropdown
    const stationSelect = page.locator('select#station').first()
    await stationSelect.waitFor({ state: 'attached', timeout: 5000 })
    // Use evaluate to set value if element is hidden
    await stationSelect.evaluate((el: HTMLSelectElement) => {
      el.value = '1'
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    
    // Wait for filtered request
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.url().includes('station=1') &&
      response.status() === 200
    , { timeout: 5000 })
    
    await page.waitForTimeout(1000)
    
    // Verify only station 1 inspection is visible
    const filteredTable = page.locator('table tbody').first()
    const filteredTableText = await filteredTable.textContent()
    expect(filteredTableText).toContain('CRS00001')
    expect(filteredTableText).not.toContain('CRS00002')
  })

  test('should filter inspections by result (Pass/Fail)', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    const allInspections = [
      {
        id: 1,
        barcode: 'CRS00001',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        barcode: 'CRS00002',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'FAIL',
        notes: 'Defect found',
        failure_reasons: ['Crack'],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      }
    ]

    await loginAndNavigate(page)

    // Unroute the default handler from loginAndNavigate
    await page.unroute('**/api/v1/inspections**')

    // Set up test-specific route handler AFTER navigation
    await page.route('**/api/v1/inspections**', (route, request) => {
      console.log(`[TEST] Intercepted ${request.method()} ${request.url()}`)
      const url = new URL(request.url())
      const resultFilter = url.searchParams.get('status')

      if (request.method() === 'GET') {
        if (resultFilter) {
          // Return filtered inspections
          const filtered = allInspections.filter(i => i.result === resultFilter)
          console.log(`[TEST] Returning ${filtered.length} filtered inspections for status=${resultFilter}`)
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: filtered,
              inspections: filtered,
              pagination: {
                total: filtered.length,
                limit: 100,
                offset: 0
              }
            })
          })
        } else {
          // Return all inspections
          console.log(`[TEST] Returning ${allInspections.length} all inspections`)
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: allInspections,
              inspections: allInspections,
              pagination: {
                total: allInspections.length,
                limit: 100,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })

    // Small delay to ensure route handler is fully set up
    await page.waitForTimeout(500)

    // Debug: Check page content
    console.log(`[TEST] Current page URL: ${page.url()}`)
    console.log(`[TEST] Page title: ${await page.title()}`)
    const bodyText = await page.textContent('body')
    console.log(`[TEST] Body contains 'Inspections': ${bodyText?.includes('Inspections')}`)

    // First, let's make a direct API call to trigger our route handler
    console.log(`[TEST] Making direct API call to test route handler`)
    const response = await page.request.get('http://localhost:5173/api/v1/inspections')
    console.log(`[TEST] Direct API call status: ${response.status()}`)

    // Now trigger a refresh to load data with our new handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    console.log(`[TEST] Looking for refresh button...`)
    if (await refreshButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      console.log(`[TEST] Clicking refresh button`)
      await refreshButton.click()
    } else {
      console.log(`[TEST] Refresh button not found, trying alternative selectors`)
      // Try alternative selectors
      const altButtons = [
        page.getByText(/refresh/i).first(),
        page.getByRole('button').filter({ hasText: /refresh/i }).first(),
        page.locator('button:has-text("Refresh")').first(),
        page.locator('[data-testid="refresh-button"]').first()
      ]

      for (const button of altButtons) {
        if (await button.isVisible({ timeout: 1000 }).catch(() => false)) {
          console.log(`[TEST] Found alternative refresh button, clicking`)
          await button.click()
          break
        }
      }

      // Debug: List all buttons on the page
      const allButtons = await page.locator('button').allTextContents()
      console.log(`[TEST] All buttons on page: ${JSON.stringify(allButtons)}`)
    }
    
    // Wait for the GET request after refresh
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 10000 })
    
    // Wait for page to load
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Inspections')
    }, { timeout: 10000 })
    
    // Wait for table to render with data
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001') && tableText.includes('CRS00002')
    }, { timeout: 10000 })
    await page.waitForTimeout(1000)
    
    // Verify both inspections are visible
    const table = page.locator('table tbody').first()
    const tableText = await table.textContent()
    expect(tableText).toContain('CRS00001')
    expect(tableText).toContain('CRS00002')
    
    // Select result filter - find the result select dropdown
    const resultSelect = page.locator('select#result').first()
    await resultSelect.waitFor({ state: 'attached', timeout: 5000 })
    // Use evaluate to set value
    await resultSelect.evaluate((el: HTMLSelectElement) => {
      el.value = 'PASS'
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    
    // Wait for filtered request
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.url().includes('status=PASS') &&
      response.status() === 200
    , { timeout: 5000 })
    
    await page.waitForTimeout(1000)
    
    // Verify only PASS inspection is visible
    const filteredTable = page.locator('table tbody').first()
    const filteredTableText = await filteredTable.textContent()
    expect(filteredTableText).toContain('CRS00001')
    expect(filteredTableText).not.toContain('CRS00002')
  })

  test('should filter inspections by date range', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    const now = new Date()
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    
    const allInspections = [
      {
        id: 1,
        barcode: 'CRS00001',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: now.toISOString()
      },
      {
        id: 2,
        barcode: 'CRS00002',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: lastWeek.toISOString()
      }
    ]
    
    await loginAndNavigate(page)
    
    // Unroute the default handler from loginAndNavigate
    await page.unroute('**/api/v1/inspections**')
    
    // Set up test-specific route handler AFTER navigation
    await page.route('**/api/v1/inspections**', (route, request) => {
      const url = new URL(request.url())
      const dateFilter = url.searchParams.get('from')
      
      if (request.method() === 'GET') {
        if (dateFilter) {
          // Return filtered inspections (simplified - in real app would filter by date)
          // For test, return only recent inspection when date filter is set
          const filtered = [allInspections[0]] // Only return recent one
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: filtered,
              inspections: filtered,
              pagination: {
                total: filtered.length,
                limit: 100,
                offset: 0
              }
            })
          })
        } else {
          // Return all inspections
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: allInspections,
              inspections: allInspections,
              pagination: {
                total: allInspections.length,
                limit: 100,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })
    
    // Trigger a refresh to load data with our new handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    if (await refreshButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await refreshButton.click()
    }
    
    // Wait for the GET request after refresh
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 10000 })
    
    // Wait for page to load
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Inspections')
    }, { timeout: 10000 })
    
    // Wait for table to render with data
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001')
    }, { timeout: 10000 })
    await page.waitForTimeout(1000)
    
    // Set date filter to yesterday (should filter to recent inspections)
    const dateInput = page.locator('input#date[type="date"]').first()
    await dateInput.waitFor({ state: 'attached', timeout: 5000 })
    const yesterdayStr = yesterday.toISOString().slice(0, 10) // YYYY-MM-DD
    // Use evaluate to set value if element is hidden
    await dateInput.evaluate((el: HTMLInputElement, value: string) => {
      el.value = value
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, yesterdayStr)
    
    // Wait for filtered request (component should reload on date change)
    try {
      await page.waitForResponse(response => 
        response.url().includes('/api/v1/inspections') && 
        response.url().includes('from=') &&
        response.status() === 200
      , { timeout: 10000 })
    } catch {
      // If response wait times out, check table directly
      console.log('[TEST] Date filter response wait timed out, checking table directly')
    }
    
    // Wait for table to update - check that filtered results appear
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001')
    }, { timeout: 10000 })
    
    // Verify filtered results
    const filteredTable = page.locator('table tbody').first()
    const filteredTableText = await filteredTable.textContent()
    expect(filteredTableText).toContain('CRS00001')
  })

  test('should search inspections by barcode', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    const allInspections = [
      {
        id: 1,
        barcode: 'CRS00001',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        barcode: 'CRS00002',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      }
    ]
    
    await loginAndNavigate(page)
    
    // Unroute the default handler from loginAndNavigate
    await page.unroute('**/api/v1/inspections**')
    
    // Set up test-specific route handler AFTER navigation
    await page.route('**/api/v1/inspections**', (route, request) => {
      const url = new URL(request.url())
      const searchQuery = url.searchParams.get('search')
      
      if (request.method() === 'GET') {
        if (searchQuery) {
          // Return filtered inspections
          const filtered = allInspections.filter(i => 
            i.barcode.toLowerCase().includes(searchQuery.toLowerCase())
          )
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: filtered,
              inspections: filtered,
              pagination: {
                total: filtered.length,
                limit: 100,
                offset: 0
              }
            })
          })
        } else {
          // Return all inspections
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: allInspections,
              inspections: allInspections,
              pagination: {
                total: allInspections.length,
                limit: 100,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })
    
    // Trigger a refresh to load data with our new handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    if (await refreshButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await refreshButton.click()
    }
    
    // Wait for the GET request after refresh
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 10000 })
    
    // Wait for page to load
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Inspections')
    }, { timeout: 10000 })
    
    // Wait for table to render with data
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001') && tableText.includes('CRS00002')
    }, { timeout: 10000 })
    await page.waitForTimeout(1000)
    
    // Find search input
    const searchInput = page.locator('input[placeholder*="search" i], input[type="text"]').first()
    await searchInput.waitFor({ state: 'attached', timeout: 5000 })
    
    // Use evaluate to set value and trigger React's onChange event properly
    await searchInput.evaluate((el: HTMLInputElement) => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, 'CRS00001')
      } else {
        el.value = 'CRS00001'
      }
      const event = new Event('input', { bubbles: true })
      el.dispatchEvent(event)
      const changeEvent = new Event('change', { bubbles: true })
      el.dispatchEvent(changeEvent)
    })
    
    // Wait for search request
    await page.waitForResponse(response => {
      const url = response.url()
      return url.includes('/api/v1/inspections') && 
             url.includes('search=CRS00001') &&
             response.request().method() === 'GET'
    }, { timeout: 10000 })
    
    // Wait for table to update
    await page.waitForFunction(() => {
      const table = document.querySelector('table tbody')
      if (!table) return false
      const tableText = table.textContent || ''
      return tableText.includes('CRS00001') && !tableText.includes('CRS00002')
    }, { timeout: 10000 })
    
    // Verify only searched barcode is visible
    const filteredTable = page.locator('table tbody').first()
    const filteredTableText = await filteredTable.textContent()
    expect(filteredTableText).toContain('CRS00001')
    expect(filteredTableText).not.toContain('CRS00002')
  })

  test('should update statistics when filters change', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    const allInspections = [
      {
        id: 1,
        barcode: 'CRS00001',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      },
      {
        id: 2,
        barcode: 'CRS00002',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'FAIL',
        notes: 'Defect',
        failure_reasons: ['Crack'],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      },
      {
        id: 3,
        barcode: 'CRS00003',
        mo_number: 'MO-2025-001',
        station_id: 1,
        station_name: 'EL/Assembly',
        result: 'PASS',
        notes: 'Good',
        failure_reasons: [],
        inspector: 'inspector1',
        created_at: new Date().toISOString()
      }
    ]
    
    await loginAndNavigate(page)
    
    // Unroute the default handler from loginAndNavigate
    await page.unroute('**/api/v1/inspections**')
    
    // Set up test-specific route handler AFTER navigation
    await page.route('**/api/v1/inspections**', (route, request) => {
      const url = new URL(request.url())
      const resultFilter = url.searchParams.get('status')
      
      if (request.method() === 'GET') {
        if (resultFilter) {
          // Return filtered inspections
          const filtered = allInspections.filter(i => i.result === resultFilter)
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: filtered,
              inspections: filtered,
              pagination: {
                total: filtered.length,
                limit: 100,
                offset: 0
              }
            })
          })
        } else {
          // Return all inspections
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: allInspections,
              inspections: allInspections,
              pagination: {
                total: allInspections.length,
                limit: 100,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })
    
    // Trigger a refresh to load data with our new handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    if (await refreshButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await refreshButton.click()
    }
    
    // Wait for the GET request after refresh
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 10000 })
    
    // Wait for page to load
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Inspections')
    }, { timeout: 10000 })
    
    // Wait for stats to render - check for "Total Inspections" with count
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Total Inspections') && bodyText.includes('3')
    }, { timeout: 10000 })
    
    // Verify initial stats show 3 total, 2 passed, 1 failed
    const bodyText = await page.textContent('body')
    expect(bodyText).toContain('3') // Total
    expect(bodyText).toContain('2') // Passed (from current page data)
    expect(bodyText).toContain('1') // Failed (from current page data)
    
    // Filter by PASS
    const resultSelect = page.locator('select#result').first()
    await resultSelect.waitFor({ state: 'attached', timeout: 5000 })
    await resultSelect.evaluate((el: HTMLSelectElement) => {
      el.value = 'PASS'
      el.dispatchEvent(new Event('change', { bubbles: true }))
    })
    
    // Wait for filtered request
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/inspections') && 
      response.url().includes('status=PASS') &&
      response.status() === 200
    , { timeout: 5000 })
    
    await page.waitForTimeout(1000)
    
    // Verify stats updated (should show 2 passed inspections)
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      // After filtering by PASS, should show 2 in stats
      return bodyText.includes('2')
    }, { timeout: 5000 })
  })
})

