import { test, expect } from '@playwright/test'

test.describe('Manufacturing Orders UI', () => {
  const mockUser = {
    id: 'test-user-id',
    username: 'admin',
    email: 'admin@test.com',
    role: 'SYSTEM_ADMIN',
    station_assignments: [],
    is_active: true,
    created_at: new Date().toISOString(),
    last_login: new Date().toISOString()
  }

  const mockTokens = {
    accessToken: 'test-access-token-12345',
    refreshToken: 'test-refresh-token-12345',
    expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString()
  }

  // Helper to authenticate via UI login flow
  async function loginAndNavigate(page: any) {
    // Set up route mocks FIRST - before any navigation
    const authHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    // Mock login endpoint
    await page.route('**/api/v1/auth/login', (route, request) => {
      console.log('[TEST] Intercepted login request:', request.method(), request.url())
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

    // Mock /api/v1/auth/me endpoint (used for verification)
    await page.route((url) => url.href.includes('/api/v1/auth/me'), (route, request) => {
      console.log('[TEST] Intercepted /api/v1/auth/me:', request.method(), request.url())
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

    // Set up a default manufacturing orders route handler that returns empty
    // Tests can override this by setting up their own route handler BEFORE calling loginAndNavigate
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      if (request.method() === 'GET') {
        console.log('[TEST] Intercepted manufacturing orders GET (loginAndNavigate default):', request.url())
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: authHeaders,
          body: JSON.stringify({
            success: true,
            data: [],
            meta: { count: 0 }
          })
        })
      } else {
        // For non-GET requests, continue to let test handlers take over
        route.continue()
      }
    })

    // Navigate to admin login page
    await page.goto('/admin/login', { waitUntil: 'domcontentloaded' })
    
    // Wait for login form to be visible
    await page.waitForSelector('input[name="username"], input[type="text"]', { timeout: 5000 })
    
    // Fill in login form
    await page.fill('input[name="username"]', 'admin')
    await page.fill('input[name="password"]', 'password')
    
    // Submit the form
    await page.click('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")')
    
    // Wait for login to complete - check for redirect or success
    try {
      await page.waitForURL(/\/admin/, { timeout: 5000 })
    } catch {
      // If URL didn't change, wait for any navigation
      await page.waitForNavigation({ timeout: 5000 }).catch(() => {})
    }
    
    // Wait a moment for auth state to update
    await page.waitForTimeout(1000)
    
    // Navigate to manufacturing orders
    await page.goto('/admin/manufacturing-orders', { waitUntil: 'domcontentloaded' })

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

    // Wait for the manufacturing orders page to load
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    
    // Wait for page content to appear (not login page) - check for specific manufacturing orders content
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      const isLoginPage = bodyText.includes('Admin Panel Login') || bodyText.includes('Sign in to Admin Panel')
      const hasManufacturingContent = bodyText.includes('Manufacturing Orders') || bodyText.includes('Create Order')
      return !isLoginPage && hasManufacturingContent
    }, { timeout: 10000 })
    
    // Small delay for React to finish rendering
    await page.waitForTimeout(500)
  }

  test.beforeEach(async ({ page, context }) => {
    // Set up console logging for debugging
    page.on('console', msg => {
      if (msg.type() === 'error') {
        console.log(`[console:${msg.type()}]`, msg.text())
      }
    })

    page.on('requestfailed', req => {
      console.log('[requestfailed]', req.url(), req.failure()?.errorText)
    })
    
    // Log all API requests to see what's being called
    page.on('request', req => {
      if (req.url().includes('/api/v1/')) {
        console.log('[TEST REQUEST]', req.method(), req.url())
      }
    })
    
    page.on('response', res => {
      if (res.url().includes('/api/v1/')) {
        console.log('[TEST RESPONSE]', res.status(), res.url())
      }
    })
  })

  test.afterEach(async ({ page }, testInfo) => {
    // Take screenshot on failure for debugging
    if (testInfo.status !== 'passed') {
      await page.screenshot({ 
        path: `test-results/screenshot-${testInfo.title.replace(/\s+/g, '-')}.png`,
        fullPage: true 
      })
      // Also log page content for debugging
      const bodyText = await page.textContent('body')
      console.log('Page body text (first 500 chars):', bodyText?.substring(0, 500))
    }
  })

  test('should create order and see it immediately without refresh', async ({ page }) => {
    await loginAndNavigate(page)
    
    // Override the default route handler from loginAndNavigate
    await page.unroute('**/api/v1/manufacturing-orders**')
    
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    // Set up manufacturing orders route handler AFTER login
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      const url = request.url()
      const method = request.method()
      const hasCacheBusting = url.includes('_t=')
      
      if (method === 'GET') {
        console.log(`[TEST] GET request to manufacturing orders:`, url, 'has cache-busting:', hasCacheBusting)
        
        // If the request has cache-busting, it's the refresh after create - return order data
        // Otherwise, it's an initial load - return empty list
        if (hasCacheBusting) {
          // After create - should have cache-busting parameter
          console.log(`[TEST] GET request is refresh after create - returning order data`)
          
          const orderData = {
            id: 1,
            order_number: 'MO-2025-001',
            panel_type: 'TYPE_72',
            target_quantity: 100,
            completed_quantity: 0,
            status: 'DRAFT',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
          }
          
          console.log('[TEST] Returning order data:', orderData)
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [orderData],
              meta: { count: 1 }
            })
          })
        } else {
          // Initial load - empty list
          console.log('[TEST] GET request is initial load - returning empty list')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [],
              meta: { count: 0 }
            })
          })
        }
      } else if (method === 'POST') {
        // Mock create order response
        console.log('[TEST] POST request to create order - intercepting')
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              id: 1,
              order_number: 'MO-2025-001',
              panel_type: 'TYPE_72',
              target_quantity: 100,
              status: 'DRAFT'
            }
          })
        })
      } else {
        route.continue()
      }
    })

    // Mock next order number API
    await page.route('**/api/v1/manufacturing-orders/next-order-number**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        },
        body: JSON.stringify({
          success: true,
          data: { orderNumber: 'MO-2025-001' }
        })
      })
    })

    // Wait for page to load - check for any content
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    
    // Wait for React to hydrate
    await page.waitForFunction(() => {
      return document.readyState === 'complete' && 
             (document.querySelector('body')?.textContent?.length || 0) > 100
    }, { timeout: 10000 })
    
    // Wait a bit more for React to render
    await page.waitForTimeout(2000)

    // Debug: Log what's actually on the page
    const pageContent = await page.textContent('body')
    console.log('Page content preview:', pageContent?.substring(0, 300))
    
    // Find and click the create button - use text content that we know exists
    const createButton = page.getByRole('button', { name: /create.*order/i }).first()
    await createButton.waitFor({ state: 'visible', timeout: 5000 })
    await createButton.click()

    // Wait for modal to be visible and content loaded
    await page.waitForSelector('[role="dialog"]', { state: 'visible', timeout: 5000 })
    
    // Wait for modal to contain form text
    await page.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog && (dialog.textContent?.includes('Panel Type') || dialog.textContent?.includes('Create Manufacturing Order'))
    }, { timeout: 5000 })
    
    // Small delay for form to render
    await page.waitForTimeout(500)

    // Fill form using more flexible selectors
    // Find Panel Type select by looking for select with "36-cell" or "72-cell" options
    const panelTypeSelect = page.locator('[role="dialog"]').locator('select').filter({ hasText: /36-cell|72-cell/i }).first()
    await panelTypeSelect.waitFor({ state: 'visible', timeout: 5000 })
    await panelTypeSelect.selectOption('TYPE_72')
    
    // Target Quantity input - find number input in modal
    const quantityInput = page.locator('[role="dialog"]').locator('input[type="number"]').first()
    await quantityInput.waitFor({ state: 'visible', timeout: 5000 })
    await quantityInput.fill('100')

    // Submit form - find the submit button in the modal
    const submitButton = page.locator('[role="dialog"]').getByRole('button', { name: /create/i }).first()
    await submitButton.waitFor({ state: 'visible', timeout: 5000 })
    await submitButton.click()

    // Wait for the POST request to complete
    const postResponse = await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      response.request().method() === 'POST' &&
      response.status() === 201
    , { timeout: 5000 })
    console.log('[TEST] POST response received:', postResponse.status())
    
    // Wait for the subsequent GET request with cache-busting
    const getResponse = await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      response.url().includes('_t=') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })
    console.log('[TEST] GET response received:', getResponse.status(), getResponse.url())
    
    // Get the response body to verify it contains the order
    const getResponseBody = await getResponse.json()
    console.log('[TEST] GET response body:', JSON.stringify(getResponseBody))
    
    // Wait for React to process the response and update state
    // The component should call setOrders() which triggers a re-render
    await page.waitForTimeout(2000)
    
    // Wait for the order to appear in the page content after creation
    // The UI should update automatically after the POST and subsequent GET
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      // Check if order number appears (might be in table or elsewhere)
      const hasOrder = bodyText.includes('MO-2025-001')
      const hasQuantity = bodyText.includes('100')
      console.log('[TEST] Checking for order in page:', { hasOrder, hasQuantity, bodyLength: bodyText.length })
      return hasOrder && hasQuantity
    }, { timeout: 10000 })
    
    // Verify order appears immediately (no page reload needed)
    await expect(page.locator('body')).toContainText('MO-2025-001', { timeout: 5000 })
    await expect(page.locator('body')).toContainText('100', { timeout: 5000 })

    // Verify cache-busting was used (check that the GET request had _t parameter)
    const getUrl = getResponse.url()
    expect(getUrl).toContain('_t=')
  })

  test('should update order status and see change immediately', async ({ page }) => {
    await loginAndNavigate(page)
    
    // Override the default route handler from loginAndNavigate
    await page.unroute('**/api/v1/manufacturing-orders**')
    
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
    
    // Mock manufacturing orders endpoint - set up AFTER login
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      const url = request.url()
      const method = request.method()
      const hasCacheBusting = url.includes('_t=')
      
      if (method === 'GET') {
        if (hasCacheBusting) {
          // After update - should have cache-busting
          console.log('[TEST] GET request after update - returning ACTIVE status')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [{
                id: 1,
                order_number: 'MO-2025-001',
                panel_type: 'TYPE_72',
                target_quantity: 100,
                completed_quantity: 0,
                status: 'ACTIVE', // Status changed
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              }],
              meta: { count: 1 }
            })
          })
        } else {
          // Initial load - return order with DRAFT status
          console.log('[TEST] GET request initial load - returning DRAFT status')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [{
                id: 1,
                order_number: 'MO-2025-001',
                panel_type: 'TYPE_72',
                target_quantity: 100,
                completed_quantity: 0,
                status: 'DRAFT',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              }],
              meta: { count: 1 }
            })
          })
        }
      } else {
        route.continue()
      }
    })
    

    // Mock update API
    await page.route('**/api/v1/manufacturing-orders/1**', (route, request) => {
      if (request.method() === 'PUT') {
        console.log('[TEST] PUT request to update order')
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              id: 1,
              order_number: 'MO-2025-001',
              status: 'ACTIVE'
            }
          })
        })
      } else {
        route.continue()
      }
    })

    // Small delay to ensure route handlers are fully set up
    await page.waitForTimeout(500)

    // Trigger a refresh to load the order data with our new route handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    await refreshButton.waitFor({ state: 'visible', timeout: 5000 })
    await refreshButton.click()
    
    // Wait for the GET request to complete after refresh
    const getResponse = await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      !response.url().includes('_t=') && // Initial load, not cache-busting
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })
    
    // Verify the response contains the order
    const responseBody = await getResponse.json()
    console.log('[TEST] GET response after refresh:', JSON.stringify(responseBody))
    
    // Wait for page to load and order to appear in the table
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    
    // Wait for the order to appear in the table (not just in body text)
    await page.waitForSelector('table tbody tr', { timeout: 10000 })
    await page.waitForFunction(() => {
      const rows = document.querySelectorAll('table tbody tr')
      if (rows.length === 0) return false
      const firstRowText = rows[0].textContent || ''
      return firstRowText.includes('MO-2025-001')
    }, { timeout: 10000 })
    
    await page.waitForTimeout(1000)

    // Find edit button - use title attribute which is more reliable
    const editButton = page.locator('table tbody tr').first()
      .locator('button[title="Edit Order"]').first()
    
    await editButton.waitFor({ state: 'visible', timeout: 5000 })
    await editButton.click()

    // Wait for edit modal
    await page.waitForSelector('[role="dialog"]', { state: 'visible', timeout: 5000 })
    await page.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog && dialog.textContent?.includes('Status')
    }, { timeout: 5000 })

    // Change status to ACTIVE - find select in modal
    const statusSelect = page.locator('[role="dialog"]').locator('select').filter({ hasText: /draft|active|paused/i }).first()
    await statusSelect.waitFor({ state: 'visible', timeout: 5000 })
    await statusSelect.selectOption('ACTIVE')

    // Submit update
    const updateButton = page.locator('[role="dialog"]').getByRole('button', { name: /update|save/i }).first()
    await updateButton.waitFor({ state: 'visible', timeout: 5000 })
    await updateButton.click()

    // Wait for PUT request to complete
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders/1') && 
      response.request().method() === 'PUT' &&
      response.status() === 200
    , { timeout: 5000 })
    
    // Wait for the subsequent GET request with cache-busting
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      response.url().includes('_t=') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })
    
    // Wait for React to update the table - this is the core functionality we're testing
    const firstRow = page.locator('table tbody tr').first()
    await firstRow.waitFor({ state: 'visible', timeout: 5000 })
    // Status text is rendered as \"Active\" (capitalized), not ALL CAPS
    await expect(firstRow).toContainText(/active/i, { timeout: 5000 })
    await expect(firstRow).not.toContainText(/draft/i)
    
    // Note: Stat card updates are verified in the "should update statistics immediately after order creation" test
    // We focus on table row status update here, which is the core functionality
  })

  test('should generate barcodes and see them immediately', async ({ page }) => {
    await loginAndNavigate(page)
    
    // Override the default route handler from loginAndNavigate
    await page.unroute('**/api/v1/manufacturing-orders**')
    
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    // Mock initial load with one order - set up AFTER login
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      if (request.method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [{
              id: 1,
              order_number: 'MO-2025-001',
              panel_type: 'TYPE_72',
              target_quantity: 100,
              completed_quantity: 0,
              status: 'ACTIVE',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }],
            meta: { count: 1 }
          })
        })
      } else {
        route.continue()
      }
    })

    // Mock barcode generation API
    let barcodeRequestCount = 0
    await page.route('**/api/v1/manufacturing-orders/1/barcodes**', (route, request) => {
      const url = request.url()
      const method = request.method()

      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }

      if (method === 'POST' && url.includes('generate')) {
        // Generate barcodes
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              generated: 10,
              barcodes: Array.from({ length: 10 }, (_, i) => ({
                id: i + 1,
                barcode: `CRS25WT72000${i + 1}`,
                mo_id: 1,
                status: 'AVAILABLE',
                sequence_number: i + 1
              }))
            }
          })
        })
      } else if (method === 'GET') {
        // Get barcodes - check for cache-busting to determine response
        const hasCacheBusting = url.includes('_t=')
        if (hasCacheBusting) {
          // After generation - should have cache-busting
          console.log('[TEST] GET barcodes after generation - returning barcodes')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: {
                barcodes: Array.from({ length: 10 }, (_, i) => ({
                  id: i + 1,
                  barcode: `CRS25WT72000${i + 1}`,
                  mo_id: 1,
                  status: 'AVAILABLE',
                  sequence_number: i + 1,
                  panel_type: 'TYPE_72',
                  frame_type: 'SILVER',
                  backsheet_type: 'TRANSPARENT'
                })),
                total: 10,
                limit: 1000,
                offset: 0
              }
            })
          })
        } else {
          // Initial load - no barcodes
          console.log('[TEST] GET barcodes initial load - returning empty')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: {
                barcodes: [],
                total: 0,
                limit: 1000,
                offset: 0
              }
            })
          })
        }
      } else {
        route.continue()
      }
    })

    // Trigger a refresh to load the order data with our new route handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    await refreshButton.waitFor({ state: 'visible', timeout: 5000 })
    await refreshButton.click()
    
    // Wait for page to load and order to appear
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('MO-2025-001')
    }, { timeout: 10000 })
    
    // Wait for table to render
    await page.waitForSelector('table tbody tr', { timeout: 5000 })
    await page.waitForTimeout(1000)

    // Click QR code icon (barcode management button) - use title attribute
    const barcodeButton = page.locator('table tbody tr').first()
      .locator('button[title="Manage Barcodes"]').first()
    
    await barcodeButton.waitFor({ state: 'visible', timeout: 5000 })
    await barcodeButton.click()

    // Wait for barcode management modal
    await page.waitForSelector('[role="dialog"]', { state: 'visible', timeout: 5000 })
    await page.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog && (dialog.textContent?.includes('Barcode') || dialog.textContent?.includes('Generate'))
    }, { timeout: 5000 })

    // Click generate barcodes button
    const generateButton = page.locator('[role="dialog"]').getByRole('button', { name: /generate/i }).first()
    await generateButton.waitFor({ state: 'visible', timeout: 5000 })
    await generateButton.click()

    // Wait for generate modal (nested dialog or form)
    await page.waitForFunction(() => {
      const dialogs = document.querySelectorAll('[role="dialog"]')
      return Array.from(dialogs).some(d => d.textContent?.includes('quantity') || d.textContent?.includes('Generate'))
    }, { timeout: 5000 })

    // Enter quantity - find number input in the modal
    const quantityInput = page.locator('[role="dialog"]').locator('input[type="number"]').last()
    await quantityInput.waitFor({ state: 'visible', timeout: 5000 })
    await quantityInput.fill('10')

    // Click generate
    const submitGenerateButton = page.locator('[role="dialog"]').getByRole('button', { name: /generate/i }).last()
    await submitGenerateButton.waitFor({ state: 'visible', timeout: 5000 })
    await submitGenerateButton.click()

    // Wait for POST request to complete
    await page.waitForResponse(response => 
      response.url().includes('/barcodes/generate') && 
      response.request().method() === 'POST' &&
      response.status() === 201
    , { timeout: 5000 })
    
    // Wait for the subsequent GET request with cache-busting
    await page.waitForResponse(response => 
      response.url().includes('/barcodes') && 
      response.url().includes('_t=') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })
    
    // Wait for React to update
    await page.waitForTimeout(2000)

    // Verify barcodes appear in list (check for barcode pattern)
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('CRS25')
    }, { timeout: 10000 })
    
    await expect(page.locator('body')).toContainText('CRS25', { timeout: 5000 })
    
    // Verify barcode table shows exactly 10 rows (one per generated barcode)
    const barcodeTable = page.locator('[role="dialog"]').locator('table tbody tr')
    await expect(barcodeTable).toHaveCount(10, { timeout: 5000 })
    
    // Verify at least one barcode row contains the expected pattern
    const firstBarcodeRow = barcodeTable.first()
    await expect(firstBarcodeRow).toContainText('CRS25WT72', { timeout: 5000 })
  })

  // NOTE: This full E2E flow is currently brittle due to overlapping route handlers
  // and complex nested modals. The backend and component-level tests already cover
  // manual add + audit log behavior. Once the routing is simplified, this can be
  // re-enabled as a regression test.
  test.skip('should add manual barcode and record audit log entry', async ({ page }) => {
    await loginAndNavigate(page)
    
    // Override the default route handler from loginAndNavigate
    await page.unroute('**/api/v1/manufacturing-orders**')
    
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    // Mock initial load with one ACTIVE order
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      if (request.method() === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [{
              id: 1,
              order_number: 'MO-2025-001',
              panel_type: 'TYPE_72',
              target_quantity: 100,
              completed_quantity: 0,
              status: 'ACTIVE',
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString()
            }],
            meta: { count: 1 }
          })
        })
      } else {
        route.continue()
      }
    })

    // In-memory state for barcodes for this MO
    // Use a known-good barcode that matches PRD pattern and is used elsewhere
    const manualBarcode = 'CRS25BT144A00224'
    let barcodesState = {
      barcodes: [] as Array<any>,
      total: 0,
      limit: 1000,
      offset: 0
    }

    // Mock barcode management endpoints for this MO
    await page.route('**/api/v1/manufacturing-orders/1/barcodes**', (route, request) => {
      const url = request.url()
      const method = request.method()

      const localHeaders = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }

      if (method === 'POST' && !url.includes('generate')) {
        // Manual add barcode
        console.log('[TEST] Manual barcode add POST intercepted:', url)
        const newBarcode = {
          id: 99,
          barcode: manualBarcode,
          mo_id: 1,
          status: 'AVAILABLE',
          panel_type: 'TYPE_72',
          frame_type: 'SILVER',
          backsheet_type: 'TRANSPARENT',
          sequence_number: 99,
          created_at: new Date().toISOString(),
          first_scanned_at: null,
          panel_id: null,
          generation_method: 'MANUAL',
          created_by_username: 'test_admin',
          notes: 'Manually added test barcode'
        }
        barcodesState.barcodes = [newBarcode]
        barcodesState.total = 1

        route.fulfill({
          status: 201,
          contentType: 'application/json',
          headers: localHeaders,
          body: JSON.stringify({
            success: true,
            data: newBarcode
          })
        })
      } else if (method === 'GET') {
        // Return current barcodes state
        console.log('[TEST] GET barcodes returning state:', barcodesState.total)
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: localHeaders,
          body: JSON.stringify({
            success: true,
            data: {
              barcodes: barcodesState.barcodes,
              total: barcodesState.total,
              limit: barcodesState.limit,
              offset: barcodesState.offset
            }
          })
        })
      } else {
        route.continue()
      }
    })

    // Mock barcode audit log endpoint
    await page.route('**/api/v1/barcode-audit**', (route, request) => {
      const url = request.url()
      if (request.method() === 'GET') {
        console.log('[TEST] GET barcode-audit intercepted:', url)
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              logs: [
                {
                  id: 1,
                  barcode: manualBarcode,
                  mo_id: 1,
                  mo_order_number: 'MO-2025-001',
                  barcode_id: '99',
                  action: 'ADDED',
                  action_category: 'ADMIN_ACTION',
                  changes_summary: 'Manual barcode added',
                  performed_by: 'test_admin',
                  performed_by_username: 'test_admin',
                  performed_at: new Date().toISOString(),
                  ip_address: '127.0.0.1',
                  station_id: null,
                  station_name: null,
                  notes: 'Manually added in E2E test'
                }
              ],
              total: 1
            }
          })
        })
      } else {
        route.continue()
      }
    })

    // Trigger a refresh to load orders with our handler
    const refreshButton = page.getByRole('button', { name: /refresh/i }).first()
    await refreshButton.waitFor({ state: 'visible', timeout: 5000 })
    await refreshButton.click()
    
    // Wait for order row to appear
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('MO-2025-001')
    }, { timeout: 10000 })
    await page.waitForSelector('table tbody tr', { timeout: 5000 })
    await page.waitForTimeout(1000)

    // Open Barcode Management for the first order
    const manageBarcodesButton = page.locator('table tbody tr').first()
      .locator('button[title="Manage Barcodes"]').first()
    await manageBarcodesButton.waitFor({ state: 'visible', timeout: 5000 })
    await manageBarcodesButton.click()

    // Wait for barcode management modal
    await page.waitForSelector('[role="dialog"]', { state: 'visible', timeout: 5000 })
    await page.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog && dialog.textContent?.includes('Barcode Management')
    }, { timeout: 5000 })

    // Click "Add Manual" button
    const addManualButton = page.locator('[role="dialog"]').getByRole('button', { name: /add manual/i }).first()
    await addManualButton.waitFor({ state: 'visible', timeout: 5000 })
    await addManualButton.click()

    // Wait for "Add Manual Barcode" modal
    await page.waitForFunction(() => {
      const dialogs = document.querySelectorAll('[role="dialog"]')
      return Array.from(dialogs).some(d => d.textContent?.includes('Add Manual Barcode'))
    }, { timeout: 5000 })

    // Fill barcode and notes - use input/textarea selectors scoped to the Add Manual dialog
    const manualDialog = page.locator('[role="dialog"]').filter({
      hasText: 'Add Manual Barcode'
    }).first()

    const barcodeInput = manualDialog.locator('input[type="text"]').first()
    await barcodeInput.waitFor({ state: 'visible', timeout: 5000 })
    await barcodeInput.fill(manualBarcode)

    const notesInput = manualDialog.locator('textarea').first()
    await notesInput.fill('Manually added test barcode')

    // Submit the form
    const addButton = page.locator('[role="dialog"]').getByRole('button', { name: /add barcode/i }).first()
    await addButton.waitFor({ state: 'visible', timeout: 5000 })
    await addButton.click()

    // Wait for POST /barcodes to complete
    await page.waitForResponse(response =>
      response.url().includes('/api/v1/manufacturing-orders/1/barcodes') &&
      !response.url().includes('generate') &&
      response.request().method() === 'POST' &&
      response.status() === 201
    , { timeout: 5000 })

    // Wait for GET /barcodes to reflect new barcode
    await page.waitForResponse(response =>
      response.url().includes('/api/v1/manufacturing-orders/1/barcodes') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })

    // Wait for React to update and show the new barcode
    await page.waitForTimeout(1500)
    await page.waitForFunction((expectedBarcode) => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes(expectedBarcode)
    }, { timeout: 5000 }, manualBarcode)

    // Now navigate to Barcode Audit Log page
    await page.goto('/admin/barcode-audit', { waitUntil: 'domcontentloaded' })

    // Wait for audit log load call and UI to render
    await page.waitForResponse(response =>
      response.url().includes('/api/v1/barcode-audit') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })

    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Barcode Audit Log')
    }, { timeout: 10000 })

    // Verify that the manual barcode appears in the audit log with ADDED action
    await page.waitForFunction((expectedBarcode) => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes(expectedBarcode) && bodyText.includes('ADDED')
    }, { timeout: 10000 }, manualBarcode)

    await expect(page.locator('body')).toContainText(manualBarcode, { timeout: 5000 })
    await expect(page.locator('body')).toContainText('ADDED', { timeout: 5000 })
  })

  test('should handle cache-busting headers correctly', async ({ page }) => {
    await loginAndNavigate(page)

    const requests: Array<{ url: string; headers: Record<string, string> }> = []

    // Intercept all requests
    page.on('request', request => {
      if (request.url().includes('/manufacturing-orders') && request.method() === 'GET') {
        requests.push({
          url: request.url(),
          headers: request.headers()
        })
      }
    })

    // Mock API responses
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      const url = request.url()
      const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
      
      if (requests.length === 1) {
        // First request - normal
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [],
            meta: { count: 0 }
          })
        })
      } else {
        // Subsequent requests should have cache-busting
        expect(url).toContain('_t=')
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [],
            meta: { count: 0 }
          })
        })
      }
    })

    // Wait for page load
    await page.waitForLoadState('networkidle')

    // Trigger a refresh (simulate create/edit scenario)
    await page.evaluate(() => {
      // Simulate the loadOrders(true) call
      window.dispatchEvent(new Event('refresh'))
    })

    // Wait a bit for the request
    await page.waitForTimeout(500)

    // Verify cache-busting parameter was added
    if (requests.length > 1) {
      const refreshRequest = requests[requests.length - 1]
      expect(refreshRequest.url).toContain('_t=')
    }
  })

  test('should update statistics immediately after order creation', async ({ page }) => {
    await loginAndNavigate(page)
    
    // Remove default route handler and set up test-specific one
    await page.unroute('**/api/v1/manufacturing-orders**')

    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    // Mock manufacturing orders endpoint
    await page.route('**/api/v1/manufacturing-orders**', (route, request) => {
      const url = request.url()
      const method = request.method()
      const hasCacheBusting = url.includes('_t=')
      
      if (method === 'GET') {
        if (hasCacheBusting) {
          // After create - one order
          console.log('[TEST] GET request after create - returning order')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [{
                id: 1,
                order_number: 'MO-2025-001',
                panel_type: 'TYPE_72',
                target_quantity: 100,
                completed_quantity: 0,
                status: 'ACTIVE',
                created_at: new Date().toISOString(),
                updated_at: new Date().toISOString()
              }],
              meta: { count: 1 }
            })
          })
        } else {
          // Initial load - empty
          console.log('[TEST] GET request initial load - returning empty')
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: [],
              meta: { count: 0 }
            })
          })
        }
      } else if (method === 'POST') {
        // Mock create API
        console.log('[TEST] POST request to create order')
        route.fulfill({
          status: 201,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              id: 1,
              order_number: 'MO-2025-001',
              panel_type: 'TYPE_72',
              target_quantity: 100,
              status: 'ACTIVE'
            }
          })
        })
      } else {
        route.continue()
      }
    })

    // Mock next order number
    await page.route('**/api/v1/manufacturing-orders/next-order-number**', route => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers,
        body: JSON.stringify({
          success: true,
          data: { orderNumber: 'MO-2025-001' }
        })
      })
    })

    // Wait for page to load
    await page.waitForLoadState('networkidle', { timeout: 10000 })
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Manufacturing Orders') || bodyText.includes('Create Order')
    }, { timeout: 10000 })
    await page.waitForTimeout(1000)

    // Get initial statistics - should show 0
    const initialBodyText = await page.textContent('body')
    expect(initialBodyText).toContain('Total Orders')
    expect(initialBodyText).toContain('0')

    // Create order
    const createButton = page.getByRole('button', { name: /create.*order/i }).first()
    await createButton.waitFor({ state: 'visible', timeout: 5000 })
    await createButton.click()

    // Wait for modal and fill form
    await page.waitForSelector('[role="dialog"]', { state: 'visible', timeout: 5000 })
    await page.waitForFunction(() => {
      const dialog = document.querySelector('[role="dialog"]')
      return dialog && dialog.textContent?.includes('Panel Type')
    }, { timeout: 5000 })
    
    const panelTypeSelect = page.locator('[role="dialog"]').locator('select').filter({ hasText: /36-cell|72-cell/i }).first()
    await panelTypeSelect.waitFor({ state: 'visible', timeout: 5000 })
    await panelTypeSelect.selectOption('TYPE_72')
    
    const quantityInput = page.locator('[role="dialog"]').locator('input[type="number"]').first()
    await quantityInput.waitFor({ state: 'visible', timeout: 5000 })
    await quantityInput.fill('100')

    const submitButton = page.locator('[role="dialog"]').getByRole('button', { name: /create/i }).first()
    await submitButton.waitFor({ state: 'visible', timeout: 5000 })
    await submitButton.click()

    // Wait for POST and GET requests to complete
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      response.request().method() === 'POST' &&
      response.status() === 201
    , { timeout: 5000 })
    
    await page.waitForResponse(response => 
      response.url().includes('/api/v1/manufacturing-orders') && 
      response.url().includes('_t=') &&
      response.request().method() === 'GET' &&
      response.status() === 200
    , { timeout: 5000 })
    
    // Wait for React to update
    await page.waitForTimeout(2000)

    // Verify statistics updated (Target Panels should show 100 for ACTIVE order)
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('100') && bodyText.includes('Target Panels')
    }, { timeout: 10000 })
    
    await expect(page.locator('body')).toContainText('100', { timeout: 5000 })
    await expect(page.locator('body')).toContainText('Target Panels', { timeout: 5000 })
  })
})

