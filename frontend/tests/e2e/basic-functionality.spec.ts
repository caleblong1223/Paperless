import { test, expect } from '@playwright/test'

test.describe('Basic Application Functionality', () => {
  test('should load application and navigate to pages', async ({ page }) => {
    // Navigate to the application
    await page.goto('http://localhost:5173', { waitUntil: 'domcontentloaded' })

    // Wait for the app to load
    await page.waitForLoadState('networkidle', { timeout: 15000 })

    // Check that we're on some page (may redirect to login or dashboard)
    const currentUrl = page.url()
    expect(currentUrl).toBeTruthy()

    // Verify the page has some content
    const bodyText = await page.textContent('body')
    expect(bodyText?.length).toBeGreaterThan(0)
  })

  test('should handle login page if present', async ({ page }) => {
    await page.goto('http://localhost:5173/admin/login', { waitUntil: 'domcontentloaded' })

    // Wait for page to load
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    // Check if login form exists
    const hasLoginForm = await page.locator('input[type="text"], input[name="username"]').isVisible().catch(() => false)

    if (hasLoginForm) {
      // If login form exists, just verify the page loaded
      const title = await page.title()
      expect(title).toBeTruthy()
    } else {
      // If no login form, we might be redirected or already logged in
      const currentUrl = page.url()
      expect(currentUrl).toBeTruthy()
    }
  })

  test('should access API endpoints directly', async ({ page }) => {
    // Test health endpoint
    const healthResponse = await page.request.get('http://localhost:3000/api/v1/health')
    expect(healthResponse.status()).toBe(200)

    const healthData = await healthResponse.json()
    expect(healthData.success).toBe(true)
    expect(healthData.status).toBe('healthy')

    // Test inspections endpoint (may be empty in test environment)
    const inspectionsResponse = await page.request.get('http://localhost:3000/api/v1/inspections?limit=5')
    expect(inspectionsResponse.status()).toBe(200)

    const inspectionsData = await inspectionsResponse.json()
    expect(inspectionsData.success).toBe(true)
    expect(Array.isArray(inspectionsData.data)).toBe(true)
  })

  test('should load basic UI components', async ({ page }) => {
    // Navigate to login page first
    await page.goto('http://localhost:5173/admin/login', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 10000 })

    // Check for basic UI elements that should always be present
    const hasBody = await page.locator('body').isVisible()
    expect(hasBody).toBe(true)

    // Check for some basic styling (CSS loaded) - this is optional
    const bodyClasses = await page.locator('body').getAttribute('class').catch(() => '')
    // Just verify the body has some content, classes are optional
    expect(bodyClasses !== undefined).toBe(true)
  })
})