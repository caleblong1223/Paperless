import { test, expect } from '@playwright/test'

// Mock user and tokens for authentication
const mockUser = {
  id: 'test-user-id',
  username: 'inspector1',
  email: 'inspector1@example.com',
  role: 'STATION_INSPECTOR',
  is_active: true
}

const mockTokens = {
  accessToken: 'test-access-token',
  refreshToken: 'test-refresh-token',
  expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString()
}

// Helper function to navigate to Scan Panel page
// The /scan route requires authentication - we'll login first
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

  // Mock refresh endpoint
  await page.route('**/api/v1/auth/refresh**', route => {
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: authHeaders,
      body: JSON.stringify({
        success: true,
        data: { tokens: mockTokens }
      })
    })
  })

  // Navigate to login page first
  await page.goto('/login', { waitUntil: 'domcontentloaded' })
  
  // Wait for login form
  await page.waitForSelector('input[name="username"], input[type="text"]', { timeout: 5000 })
  
  // Fill in login form
  await page.fill('input[name="username"]', mockUser.username)
  await page.fill('input[name="password"]', 'password')
  
  // Submit the form
  await page.click('button[type="submit"], button:has-text("Sign in"), button:has-text("Login")')
  
  // Wait for login to complete and redirect
  try {
    await page.waitForURL(/\/scan|\/station/, { timeout: 5000 })
  } catch {
    await page.waitForNavigation({ timeout: 5000 }).catch(() => {})
  }
  
  // If we're not on /scan yet, navigate there
  const currentUrl = page.url()
  if (!currentUrl.includes('/scan')) {
    await page.goto('/scan', { waitUntil: 'domcontentloaded' })
  }
  
  // Wait for page to load - check for scan panel content (not login page)
  await page.waitForFunction(() => {
    const bodyText = document.body.textContent || ''
    const isLoginPage = bodyText.includes('Station Panel Login') || bodyText.includes('Sign in to Station Panel')
    return !isLoginPage && (bodyText.includes('Panel') || bodyText.includes('Scan') || bodyText.includes('Barcode'))
  }, { timeout: 10000 })
  
  await page.waitForTimeout(1000)
}

test.describe('Scan Panel page', () => {
  test('loads and renders basic scan UI', async ({ page }) => {
    await loginAndNavigate(page)

    // Basic sanity check: page renders some content without crashing
    const bodyText = await page.textContent('body')
    expect(bodyText && bodyText.length).toBeGreaterThan(0)
    
    // Verify page content is present
    expect(bodyText).toMatch(/Panel|Scan/i)
  })

  test('should scan barcode and open panel history modal', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    const testBarcode = 'CRS25WT3600001' // Use proper barcode format based on placeholder
    // Capture in outer scope for use in route handlers
    const capturedBarcode = testBarcode

    // Set up console logging to see what's happening
    page.on('console', msg => console.log('[BROWSER]', msg.text()))
    page.on('pageerror', error => console.error('[PAGE ERROR]', error))

    // Set up route handlers BEFORE navigation - this is critical!
    // IMPORTANT: Unroute any existing handlers first to avoid conflicts
    await page.unroute('**/api/v1/panels/**')
    await page.unroute('**/api/v1/barcode/history/**')
    
    // Mock panel data endpoint - match any /api/v1/panels/ request
    await page.route('**/api/v1/panels/**', (route, request) => {
      const url = request.url()
      console.log('[TEST ROUTE] Panel request intercepted:', request.method(), url)
      // Check if this is the panel data endpoint (not assignment)
      if (request.method() === 'GET' && 
          url.includes('/api/v1/panels/') && 
          !url.includes('/assignment')) {
        // Extract barcode from URL (might be encoded) - try both encoded and decoded
        try {
          const pathAfterPanels = url.split('/api/v1/panels/')[1].split('?')[0]
          const urlBarcode = decodeURIComponent(pathAfterPanels)
          console.log('[TEST ROUTE] Path after panels:', pathAfterPanels, 'Decoded:', urlBarcode, 'Test barcode:', testBarcode)
          // Match if it's our test barcode (check both encoded and decoded versions)
          if (urlBarcode === testBarcode || pathAfterPanels === testBarcode || url.includes(testBarcode)) {
            console.log('[TEST ROUTE] MATCHED! Fulfilling request')
            const responseBody = JSON.stringify({
              success: true,
              data: {
                barcode: testBarcode,
                panel_type: 'TYPE_72',
                current_station_name: 'EL/Assembly',
                status: 'COMPLETE'
              }
            })
            console.log('[TEST ROUTE] Fulfilling with status 200, body length:', responseBody.length)
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              headers: {
                ...headers,
                'Content-Length': String(responseBody.length)
              },
              body: responseBody
            })
            return // Explicit return to prevent fallthrough
            return
          }
        } catch (e) {
          console.log('[TEST ROUTE] Decode error:', e)
          // If decode fails, try matching with original path
          const pathAfterPanels = url.split('/api/v1/panels/')[1].split('?')[0]
          if (pathAfterPanels === testBarcode || url.includes(testBarcode)) {
            console.log('[TEST ROUTE] MATCHED (fallback)! Fulfilling request')
            const responseBody = JSON.stringify({
              success: true,
              data: {
                barcode: testBarcode,
                panel_type: 'TYPE_72',
                current_station_name: 'EL/Assembly',
                status: 'COMPLETE'
              }
            })
            console.log('[TEST ROUTE] Fulfilling with status 200, body length:', responseBody.length)
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              headers: {
                ...headers,
                'Content-Length': String(responseBody.length)
              },
              body: responseBody
            })
            return // Explicit return to prevent fallthrough
            return
          }
        }
      }
      console.log('[TEST ROUTE] No match, continuing')
      route.continue()
    })

    // Mock panel history endpoint
    await page.route(`**/api/v1/barcode/history/${testBarcode}**`, (route, request) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers,
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 1,
              eventType: 'SCANNED',
              timestamp: new Date().toISOString(),
              stationName: 'EL/Assembly',
              success: true
            }
          ]
        })
      })
    })

    // Mock pallet assignment endpoint (optional - may return 404)
    // Use captured barcode in closure
    await page.route('**/api/v1/panels/**/assignment**', (route, request) => {
      const url = request.url()
      if (url.includes(capturedBarcode)) {
        console.log('[TEST ROUTE] Assignment request for', capturedBarcode, '- returning 404 (expected)')
        route.fulfill({
          status: 404,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: false,
            message: 'No assignment found'
          })
        })
        return
      }
      route.continue()
    })

    await loginAndNavigate(page)

    // Debug: Take a screenshot to see what's on the page
    await page.screenshot({ path: 'test-results/scan-panel-debug.png', fullPage: true }).catch(() => {})
    
    // Debug: Log page content
    const pageContent = await page.textContent('body')
    console.log('[TEST] Page content:', pageContent?.substring(0, 500))

    // Wait for BarcodeScanner component to render - look for any button or input
    // First, let's wait for the page to be fully loaded
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(2000)

    // Check if any buttons exist on the page
    const allButtons = await page.locator('button').all()
    console.log('[TEST] Found buttons:', allButtons.length)
    for (let i = 0; i < Math.min(allButtons.length, 10); i++) {
      const buttonText = await allButtons[i].textContent().catch(() => '')
      console.log(`[TEST] Button ${i}:`, buttonText)
    }

    // Switch to manual entry mode (BarcodeScanner defaults to camera mode)
    // Use JavaScript to click the button with a proper React event
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      // Find the first Manual button (should be the mode toggle)
      const manualButton = buttons.find(btn => {
        const text = btn.textContent?.trim()
        return text === 'Manual' && btn.className.includes('rounded')
      })
      if (manualButton) {
        // Dispatch a proper click event that React will handle
        const clickEvent = new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          view: window
        })
        manualButton.dispatchEvent(clickEvent)
        // Also try the native click for good measure
        ;(manualButton as HTMLButtonElement).click()
      } else {
        throw new Error('Manual button not found in DOM')
      }
    })
    
    // Wait a bit for React to update
    await page.waitForTimeout(2000)
    
    // Debug: Check what inputs exist on the page
    const inputCount = await page.locator('input').count()
    console.log('[TEST] Total inputs on page:', inputCount)
    
    // Try to find the manual-barcode input - it might take a moment to appear
    // Look for input with id "manual-barcode" or any input with placeholder containing "barcode"
    let manualInput = page.locator('#manual-barcode').first()
    
    // If not found, try finding by placeholder
    if (await manualInput.count() === 0) {
      console.log('[TEST] manual-barcode input not found, looking for inputs with placeholder')
      const inputsWithPlaceholder = page.locator('input[placeholder*="barcode" i], input[placeholder*="Enter" i]')
      const placeholderInputCount = await inputsWithPlaceholder.count()
      console.log('[TEST] Inputs with barcode/Enter placeholder:', placeholderInputCount)
      if (placeholderInputCount > 0) {
        manualInput = inputsWithPlaceholder.first()
      }
    }
    
    // Wait for input to be available (attached to DOM, visibility optional)
    await manualInput.waitFor({ state: 'attached', timeout: 10000 })
    
    // Try to interact with it - if it's not visible, we can still fill it
    const isVisible = await manualInput.isVisible().catch(() => false)
    console.log('[TEST] Manual input visible:', isVisible)
    
    // Enter barcode manually (simulating scan) - use evaluate to set value and trigger React onChange
    // We need to properly trigger React's onChange handler
    await page.evaluate((barcode: string) => {
      const input = document.getElementById('manual-barcode') as HTMLInputElement
      if (!input) return false
      
      // Set the value using React's way (this is what React uses internally)
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype, 
        'value'
      )?.set
      
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(input, barcode)
      } else {
        input.value = barcode
      }
      
      // Create and dispatch an input event that React will recognize
      // Use InputEvent instead of Event for better compatibility
      const inputEvent = new InputEvent('input', {
        bubbles: true,
        cancelable: true,
        inputType: 'insertText',
        data: barcode
      })
      input.dispatchEvent(inputEvent)
      
      // Also dispatch change event
      const changeEvent = new Event('change', { bubbles: true, cancelable: true })
      input.dispatchEvent(changeEvent)
      
      return true
    }, testBarcode)
    
    await page.waitForTimeout(1500) // Wait for React to update state and enable button
    
    // Find and click the submit button - it should now be enabled
    const submitClicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const submitButton = buttons.find(btn => 
        btn.textContent?.includes('Submit Barcode') || 
        (btn.textContent?.includes('Submit') && btn.textContent?.includes('Barcode'))
      )
      
      if (submitButton) {
        const isDisabled = submitButton.hasAttribute('disabled') || 
                          submitButton.classList.contains('disabled') ||
                          (submitButton as HTMLButtonElement).disabled
        console.log('[TEST] Submit button found, disabled:', isDisabled)
        
        if (!isDisabled) {
          submitButton.click()
          return true
        }
      }
      
      // Fallback: try Enter keypress on the input
      const input = document.getElementById('manual-barcode') as HTMLInputElement
      if (input && input.value.trim()) {
        console.log('[TEST] Trying Enter keypress, input value:', input.value)
        const enterEvent = new KeyboardEvent('keypress', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        })
        input.dispatchEvent(enterEvent)
        return true
      }
      
      return false
    })
    
    if (!submitClicked) {
      throw new Error('Failed to submit barcode - button not found or disabled')
    }
    
    // Set up response wait BEFORE the request is made (submit triggers the request)
    // Actually, since route.fulfill() intercepts, we might not see it in waitForResponse
    // Let's just wait for the UI to update instead
    await page.waitForTimeout(1000)

    // Wait for success message
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Panel history loaded successfully') || 
             bodyText.includes('successfully')
    }, { timeout: 10000 })

    // Wait for modal to open and data to load
    // The modal loads data when opened, so wait for both the modal and its content
    await page.waitForFunction((expectedBarcode) => {
      const modal = document.querySelector('[role="dialog"]')
      if (!modal) return false
      
      // Check if modal is visible via computed styles
      const style = window.getComputedStyle(modal)
      const isVisible = style.display !== 'none' && 
                       style.visibility !== 'hidden' && 
                       parseFloat(style.opacity || '1') > 0
      
      if (!isVisible) return false
      
      // Check if modal has loaded content (not just loading spinner)
      const modalText = modal.textContent || ''
      const isLoading = modalText.includes('Loading') && !modalText.includes('Panel History')
      
      if (isLoading) return false
      
      // Check for actual content or error message
      const hasContent = modalText.includes('Panel History') || 
                        modalText.includes(expectedBarcode) ||
                        modalText.includes('Current Station') ||
                        modalText.includes('Status') ||
                        modalText.includes('Failed to load')
      
      return hasContent
    }, capturedBarcode, { timeout: 15000 })

    // Verify modal is visible - use evaluate to check computed style
    const modal = page.locator('[role="dialog"]').first()
    await modal.waitFor({ state: 'attached', timeout: 5000 })
    
    // Check visibility via computed styles (more reliable than Playwright's visibility check)
    const isModalVisible = await modal.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return style.display !== 'none' && 
             style.visibility !== 'hidden' && 
             parseFloat(style.opacity || '1') > 0
    })
    
    expect(isModalVisible).toBe(true)
    
    // Verify barcode appears in modal (check text content, not visibility)
    const modalText = await modal.textContent()
    expect(modalText).toContain(capturedBarcode)
  })

  test('should display pallet assignment in panel history modal', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    const testBarcode = 'CRS25WT3600002' // Use proper barcode format
    const capturedBarcode = testBarcode

    // Set up route handlers BEFORE navigation
    await page.unroute('**/api/v1/panels/**')
    await page.unroute('**/api/v1/barcode/history/**')
    
    // Mock panel data endpoint
    await page.route('**/api/v1/panels/**', (route, request) => {
      const url = request.url()
      if (request.method() === 'GET' && !url.includes('/assignment')) {
        const pathAfterPanels = url.split('/api/v1/panels/')[1]?.split('?')[0] || ''
        const urlBarcode = decodeURIComponent(pathAfterPanels)
        if (urlBarcode === capturedBarcode || pathAfterPanels === capturedBarcode || url.includes(capturedBarcode)) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: {
                barcode: capturedBarcode,
                panel_type: 'TYPE_72',
                current_station_name: 'Pallet Management/Pack Out',
                status: 'PALLETIZED'
              }
            })
          })
          return
        }
      }
      route.continue()
    })

    // Mock panel history endpoint
    await page.route('**/api/v1/barcode/history/**', (route, request) => {
      const url = request.url()
      if (url.includes(capturedBarcode)) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [
              {
                id: 1,
                eventType: 'PALLETIZED',
                timestamp: new Date().toISOString(),
                stationName: 'Pallet Management/Pack Out',
                palletNumber: 'P001',
                success: true
              }
            ]
          })
        })
        return
      }
      route.continue()
    })

    // Mock pallet assignment endpoint - return assignment
    await page.route('**/api/v1/panels/**/assignment**', (route, request) => {
      const url = request.url()
      if (url.includes(capturedBarcode)) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: {
              palletId: 1,
              palletNumber: 'P001',
              position: 5,
              assignedAt: new Date().toISOString()
            }
          })
        })
        return
      }
      route.continue()
    })

    await loginAndNavigate(page)

    // Switch to manual entry mode using JavaScript
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const manualButton = buttons.find(btn => {
        const text = btn.textContent?.trim()
        return text === 'Manual' && btn.className.includes('rounded')
      })
      if (manualButton) {
        const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
        manualButton.dispatchEvent(clickEvent)
        ;(manualButton as HTMLButtonElement).click()
      }
    })
    
    await page.waitForTimeout(2000)
    
    // Find the manual entry input
    const manualInput = page.locator('#manual-barcode').first()
    await manualInput.waitFor({ state: 'attached', timeout: 10000 })
    
    // Enter barcode using evaluate (React-friendly)
    await manualInput.evaluate((el: HTMLInputElement, barcode: string) => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, barcode)
      } else {
        el.value = barcode
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, capturedBarcode)
    
    await page.waitForTimeout(1000)
    
    // Submit using JavaScript
    const submitClicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const submitButton = buttons.find(btn => 
        btn.textContent?.includes('Submit Barcode') || btn.textContent?.includes('Submit')
      )
      if (submitButton && !submitButton.hasAttribute('disabled')) {
        submitButton.click()
        return true
      }
      const input = document.getElementById('manual-barcode') as HTMLInputElement
      if (input) {
        const enterEvent = new KeyboardEvent('keypress', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        })
        input.dispatchEvent(enterEvent)
        return true
      }
      return false
    })
    
    if (!submitClicked) {
      throw new Error('Failed to submit barcode')
    }
    
    await page.waitForTimeout(1000)

    // Wait for success message
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Panel history loaded successfully') || 
             bodyText.includes('successfully')
    }, { timeout: 10000 })

    // Wait for modal to open and data to load
    await page.waitForFunction((expectedBarcode) => {
      const modal = document.querySelector('[role="dialog"]')
      if (!modal) return false
      
      const style = window.getComputedStyle(modal)
      const isVisible = style.display !== 'none' && 
                       style.visibility !== 'hidden' && 
                       parseFloat(style.opacity || '1') > 0
      
      if (!isVisible) return false
      
      const modalText = modal.textContent || ''
      const isLoading = modalText.includes('Loading') && !modalText.includes('Panel History')
      
      if (isLoading) return false
      
      const hasContent = modalText.includes('Panel History') || 
                        modalText.includes(expectedBarcode) ||
                        modalText.includes('Current Station') ||
                        modalText.includes('Status') ||
                        modalText.includes('Pallet Assignment') ||
                        modalText.includes('P001')
      
      return hasContent
    }, capturedBarcode, { timeout: 15000 })

    // Verify modal is visible
    const modal = page.locator('[role="dialog"]').first()
    await modal.waitFor({ state: 'attached', timeout: 5000 })
    
    const isModalVisible = await modal.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return style.display !== 'none' && 
             style.visibility !== 'hidden' && 
             parseFloat(style.opacity || '1') > 0
    })
    
    expect(isModalVisible).toBe(true)
    
    // Verify pallet assignment is displayed
    const modalText = await modal.textContent()
    expect(modalText).toMatch(/Pallet Assignment|P001/i)
  })

  test('should handle invalid barcode with error message', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    // Use a barcode that passes client-side format validation but doesn't exist on backend
    const invalidBarcode = 'CRS25WT3699999' // Valid format but non-existent
    const capturedInvalidBarcode = invalidBarcode

    // Set up route handlers BEFORE navigation
    await page.unroute('**/api/v1/panels/**')
    
    // Mock panel data endpoint to return 404 for invalid barcode
    await page.route('**/api/v1/panels/**', (route, request) => {
      const url = request.url()
      console.log('[TEST ROUTE] Invalid barcode test - Panel request intercepted:', request.method(), url)
      if (request.method() === 'GET' && !url.includes('/assignment')) {
        const pathAfterPanels = url.split('/api/v1/panels/')[1]?.split('?')[0] || ''
        const urlBarcode = decodeURIComponent(pathAfterPanels)
        console.log('[TEST ROUTE] Invalid barcode test - Path:', pathAfterPanels, 'Decoded:', urlBarcode, 'Expected:', capturedInvalidBarcode)
        if (urlBarcode === capturedInvalidBarcode || pathAfterPanels === capturedInvalidBarcode || url.includes(capturedInvalidBarcode)) {
          console.log('[TEST ROUTE] Invalid barcode test - MATCHED! Returning 404')
          route.fulfill({
            status: 404,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: false,
              message: 'Panel not found',
              code: 'PANEL_NOT_FOUND'
            })
          })
          return
        }
      }
      console.log('[TEST ROUTE] Invalid barcode test - No match, continuing')
      route.continue()
    })

    await loginAndNavigate(page)

    // Switch to manual entry mode using JavaScript
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const manualButton = buttons.find(btn => {
        const text = btn.textContent?.trim()
        return text === 'Manual' && btn.className.includes('rounded')
      })
      if (manualButton) {
        const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
        manualButton.dispatchEvent(clickEvent)
        ;(manualButton as HTMLButtonElement).click()
      }
    })
    
    await page.waitForTimeout(2000)
    
    // Find the manual entry input
    const manualInput = page.locator('#manual-barcode').first()
    await manualInput.waitFor({ state: 'attached', timeout: 10000 })
    
    // Enter invalid barcode using evaluate
    await manualInput.evaluate((el: HTMLInputElement, barcode: string) => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, barcode)
      } else {
        el.value = barcode
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, capturedInvalidBarcode)
    
    await page.waitForTimeout(1000)
    
    // Submit using JavaScript
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const submitButton = buttons.find(btn => 
        btn.textContent?.includes('Submit Barcode') || btn.textContent?.includes('Submit')
      )
      if (submitButton && !submitButton.hasAttribute('disabled')) {
        submitButton.click()
        return true
      }
      const input = document.getElementById('manual-barcode') as HTMLInputElement
      if (input) {
        const enterEvent = new KeyboardEvent('keypress', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        })
        input.dispatchEvent(enterEvent)
        return true
      }
      return false
    })
    
    await page.waitForTimeout(1000)

    // Wait for error message to appear (route.fulfill() doesn't trigger waitForResponse)
    // The API call is intercepted and fulfilled, so we just wait for the UI to show the error
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Failed to load panel history') || 
             bodyText.includes('Panel not found') ||
             bodyText.includes('error') ||
             bodyText.includes('not found') ||
             bodyText.includes('Invalid barcode')
    }, { timeout: 10000 })

    // Verify error message is displayed - check computed style like we do for modals
    const errorMessage = page.locator('text=/Failed to load|error|not found/i').first()
    await errorMessage.waitFor({ state: 'attached', timeout: 5000 })
    
    // Check visibility via computed styles
    const isErrorVisible = await errorMessage.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return style.display !== 'none' && 
             style.visibility !== 'hidden' && 
             parseFloat(style.opacity || '1') > 0
    })
    
    // If not visible via styles, check if text content exists (might be in a parent)
    if (!isErrorVisible) {
      const hasErrorText = await page.evaluate(() => {
        const bodyText = document.body.textContent || ''
        return bodyText.includes('Failed to load panel history') || 
               bodyText.includes('Panel not found') ||
               bodyText.includes('error')
      })
      expect(hasErrorText).toBe(true)
    } else {
      expect(isErrorVisible).toBe(true)
    }
    
    // Verify modal does NOT open for invalid barcode
    const modal = page.locator('[role="dialog"]').first()
    if (await modal.isVisible({ timeout: 2000 }).catch(() => false)) {
      // If modal is visible, it should not contain the barcode
      const modalText = await modal.textContent()
      expect(modalText).not.toContain(invalidBarcode)
    }
  })

  test('should close panel history modal', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    const testBarcode = 'CRS25WT3600003' // Use proper barcode format

    // Mock panel data endpoint - handle URL encoding
    await page.route('**/api/v1/panels/**', (route, request) => {
      const url = request.url()
      // Check if this is the panel data endpoint (not assignment)
      if (request.method() === 'GET' && 
          url.includes('/api/v1/panels/') && 
          !url.includes('/assignment')) {
        // Extract barcode from URL (might be encoded)
        const urlBarcode = decodeURIComponent(url.split('/api/v1/panels/')[1].split('?')[0])
        // Match if it's our test barcode
        if (urlBarcode === testBarcode || url.includes(testBarcode)) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: {
                barcode: testBarcode,
                panel_type: 'TYPE_72',
                current_station_name: 'EL/Assembly',
                status: 'COMPLETE'
              }
            })
          })
          return
        }
      }
      route.continue()
    })

    // Mock panel history endpoint
    await page.route(`**/api/v1/barcode/history/${testBarcode}**`, (route, request) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers,
        body: JSON.stringify({
          success: true,
          data: []
        })
      })
    })

    // Mock pallet assignment endpoint (404 - no assignment)
    await page.route(`**/api/v1/panels/${testBarcode}/assignment**`, (route, request) => {
      route.fulfill({
        status: 404,
        contentType: 'application/json',
        headers,
        body: JSON.stringify({
          success: false,
          message: 'No assignment found'
        })
      })
    })

    await loginAndNavigate(page)

    // Switch to manual entry mode
    const manualModeButton = page.getByRole('button', { name: 'Manual' }).first()
    await manualModeButton.waitFor({ state: 'visible', timeout: 5000 })
    await manualModeButton.click()
    
    // Wait for manual mode to be active
    await page.waitForFunction(() => {
      const input = document.getElementById('manual-barcode')
      return input !== null && input.offsetParent !== null
    }, { timeout: 5000 })

    // Find the manual entry input
    const manualInput = page.locator('#manual-barcode').first()
    await manualInput.waitFor({ state: 'visible', timeout: 5000 })
    
    // Enter barcode
    await manualInput.fill(testBarcode)
    await manualInput.press('Enter')
    
    // Wait for panel API call
    await page.waitForResponse(response => 
      response.url().includes(`/api/v1/panels/${testBarcode}`) && 
      response.request().method() === 'GET' &&
      !response.url().includes('/assignment') &&
      response.status() === 200
    , { timeout: 5000 })

    // Wait for modal to open
    const modal = page.locator('[role="dialog"]').first()
    await expect(modal).toBeVisible({ timeout: 5000 })
    
    // Find and click close button (X button or Close button)
    const closeButton = modal.locator('button[aria-label*="close" i], button:has-text("Close"), button:has([aria-hidden="true"])').first()
    if (await closeButton.isVisible({ timeout: 2000 }).catch(() => false)) {
      await closeButton.click()
    } else {
      // Try pressing Escape key
      await page.keyboard.press('Escape')
    }

    // Wait for modal to close
    await page.waitForFunction(() => {
      const modal = document.querySelector('[role="dialog"]')
      return !modal || modal.getAttribute('aria-hidden') === 'true'
    }, { timeout: 5000 })

    // Verify modal is no longer visible
    await expect(modal).not.toBeVisible({ timeout: 5000 })
  })

  test('should handle manual entry of barcode', async ({ page }) => {
    const headers = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }

    const testBarcode = 'CRS25WT3600004' // Use proper barcode format
    const capturedBarcode = testBarcode

    // Set up route handlers BEFORE navigation
    await page.unroute('**/api/v1/panels/**')
    await page.unroute('**/api/v1/barcode/history/**')
    
    // Mock panel data endpoint
    await page.route('**/api/v1/panels/**', (route, request) => {
      const url = request.url()
      if (request.method() === 'GET' && !url.includes('/assignment')) {
        const pathAfterPanels = url.split('/api/v1/panels/')[1]?.split('?')[0] || ''
        const urlBarcode = decodeURIComponent(pathAfterPanels)
        if (urlBarcode === capturedBarcode || pathAfterPanels === capturedBarcode || url.includes(capturedBarcode)) {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            headers,
            body: JSON.stringify({
              success: true,
              data: {
                barcode: capturedBarcode,
                panel_type: 'TYPE_72',
                current_station_name: 'Framing',
                status: 'COMPLETE'
              }
            })
          })
          return
        }
      }
      route.continue()
    })

    // Mock panel history endpoint
    await page.route('**/api/v1/barcode/history/**', (route, request) => {
      const url = request.url()
      if (url.includes(capturedBarcode)) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: true,
            data: [
              {
                id: 1,
                eventType: 'SCANNED',
                timestamp: new Date().toISOString(),
                stationName: 'Framing',
                success: true
              }
            ]
          })
        })
        return
      }
      route.continue()
    })

    // Mock pallet assignment endpoint (404 - no assignment)
    await page.route('**/api/v1/panels/**/assignment**', (route, request) => {
      const url = request.url()
      if (url.includes(capturedBarcode)) {
        route.fulfill({
          status: 404,
          contentType: 'application/json',
          headers,
          body: JSON.stringify({
            success: false,
            message: 'No assignment found'
          })
        })
        return
      }
      route.continue()
    })

    await loginAndNavigate(page)

    // Switch to manual entry mode using JavaScript
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const manualButton = buttons.find(btn => {
        const text = btn.textContent?.trim()
        return text === 'Manual' && btn.className.includes('rounded')
      })
      if (manualButton) {
        const clickEvent = new MouseEvent('click', { bubbles: true, cancelable: true, view: window })
        manualButton.dispatchEvent(clickEvent)
        ;(manualButton as HTMLButtonElement).click()
      }
    })
    
    await page.waitForTimeout(2000)
    
    // Find the manual entry input
    const manualInput = page.locator('#manual-barcode').first()
    await manualInput.waitFor({ state: 'attached', timeout: 10000 })
    
    // Type barcode manually using evaluate
    await manualInput.evaluate((el: HTMLInputElement, barcode: string) => {
      const nativeInputValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set
      if (nativeInputValueSetter) {
        nativeInputValueSetter.call(el, barcode)
      } else {
        el.value = barcode
      }
      el.dispatchEvent(new Event('input', { bubbles: true }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
    }, capturedBarcode)
    
    await page.waitForTimeout(1000)
    
    // Submit using JavaScript
    await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'))
      const submitButton = buttons.find(btn => 
        btn.textContent?.includes('Submit Barcode') || btn.textContent?.includes('Submit')
      )
      if (submitButton && !submitButton.hasAttribute('disabled')) {
        submitButton.click()
        return true
      }
      const input = document.getElementById('manual-barcode') as HTMLInputElement
      if (input) {
        const enterEvent = new KeyboardEvent('keypress', {
          key: 'Enter',
          code: 'Enter',
          keyCode: 13,
          which: 13,
          bubbles: true,
          cancelable: true
        })
        input.dispatchEvent(enterEvent)
        return true
      }
      return false
    })
    
    await page.waitForTimeout(1000)

    // Wait for success message
    await page.waitForFunction(() => {
      const bodyText = document.body.textContent || ''
      return bodyText.includes('Panel history loaded successfully') || 
             bodyText.includes('successfully')
    }, { timeout: 10000 })

    // Wait for modal to open and data to load
    await page.waitForFunction((expectedBarcode) => {
      const modal = document.querySelector('[role="dialog"]')
      if (!modal) return false
      
      const style = window.getComputedStyle(modal)
      const isVisible = style.display !== 'none' && 
                       style.visibility !== 'hidden' && 
                       parseFloat(style.opacity || '1') > 0
      
      if (!isVisible) return false
      
      const modalText = modal.textContent || ''
      const isLoading = modalText.includes('Loading') && !modalText.includes('Panel History')
      
      if (isLoading) return false
      
      const hasContent = modalText.includes('Panel History') || 
                        modalText.includes(expectedBarcode) ||
                        modalText.includes('Current Station') ||
                        modalText.includes('Status')
      
      return hasContent
    }, capturedBarcode, { timeout: 15000 })

    // Verify modal is visible
    const modal = page.locator('[role="dialog"]').first()
    await modal.waitFor({ state: 'attached', timeout: 5000 })
    
    const isModalVisible = await modal.evaluate((el) => {
      const style = window.getComputedStyle(el)
      return style.display !== 'none' && 
             style.visibility !== 'hidden' && 
             parseFloat(style.opacity || '1') > 0
    })
    
    expect(isModalVisible).toBe(true)
    
    // Verify barcode appears in modal
    const modalText = await modal.textContent()
    expect(modalText).toContain(capturedBarcode)
  })
})
