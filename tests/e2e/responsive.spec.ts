import { test, expect } from '@playwright/test';

test.describe('PharmaTrace Multi-Viewport Responsive QA', () => {
  test('Desktop Viewport (1280x800): Full sidebar, grid layouts, and two-column work surfaces', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/login');
    await page.fill('input[type="email"]', 'admin@pharmatrace.com');
    await page.fill('input[type="password"]', 'Password@123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*\/dashboard/);

    // Desktop sidebar is visible
    const sidebar = page.locator('aside');
    await expect(sidebar).toBeVisible();

    // Verify 3D stat card layout
    await expect(page.locator('text=Operational Session Context')).toBeVisible();
    await expect(page.locator('text=QR Serialization')).toBeVisible();
    await expect(page.locator('text=Logistics Units')).toBeVisible();
    await expect(page.locator('text=Audit Governance')).toBeVisible();

    // Check Settings layout in desktop view
    await page.goto('/admin/settings');
    await expect(page.locator('text=GS1 Logistics & System Configuration')).toBeVisible();
    await expect(page.locator('text=Synthesized SSCC-18 Syntax Preview')).toBeVisible();

    // Verify no horizontal document overflow
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('Tablet Viewport (768x1024): Adaptive layout, table scrolling, and responsive cards', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/login');
    await page.fill('input[type="email"]', 'admin@pharmatrace.com');
    await page.fill('input[type="password"]', 'Password@123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*\/dashboard/);

    await page.goto('/history');

    // History table and headers render properly
    await expect(page.locator('text=Traceability Record History')).toBeVisible();
    const tableContainer = page.locator('table').first();
    await expect(tableContainer).toBeVisible();

    // Verify document width integrity
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);
  });

  test('Mobile Viewport (375x667): Drawer toggle, mobile drawer navigation, stacked cards, and responsive preview', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/login');
    await page.fill('input[type="email"]', 'admin@pharmatrace.com');
    await page.fill('input[type="password"]', 'Password@123');
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/.*\/dashboard/);

    // Mobile header with hamburger menu button is visible
    const menuButton = page.locator('button[aria-label="Open mobile menu"]');
    await expect(menuButton).toBeVisible();

    // Open mobile sidebar drawer
    await menuButton.click();

    // Verify close button is visible in open drawer
    const closeButton = page.locator('button[aria-label="Close navigation"]');
    await expect(closeButton).toBeVisible();

    // Verify navigation links in drawer
    const historyLink = page.locator('nav a[href="/history"]').first();
    await expect(historyLink).toBeVisible();

    // Close drawer via close button
    await closeButton.click();
    await expect(page.locator('aside')).not.toBeInViewport();

    // Navigate to History on mobile
    await page.goto('/history');
    await expect(page.locator('text=Traceability Record History')).toBeVisible();

    // Verify filter card is stacked and responsive
    await expect(page.locator('input[placeholder*="Search by PRC"]')).toBeVisible();

    // Verify public verification canvas scales within mobile viewport
    const samplePayload = {
      v: 1,
      prc: 'PRC-MEDA-000001',
      sscc: '089012340000000018',
      data: {
        batch_number: 'B7721',
        expiry_date: '2027-12-31'
      }
    };
    const encodedPayload = Buffer.from(JSON.stringify(samplePayload)).toString('base64url');
    await page.goto(`/verify?data=${encodedPayload}`);

    await expect(page.locator('text=AUTHENTICITY VERIFICATION PORTAL')).toBeVisible();
    await expect(page.locator('.print-mode')).toBeVisible();

    // Verify no horizontal document overflow on mobile
    const hasHorizontalOverflow = await page.evaluate(() => {
      return document.documentElement.scrollWidth > window.innerWidth;
    });
    expect(hasHorizontalOverflow).toBe(false);
  });
});
