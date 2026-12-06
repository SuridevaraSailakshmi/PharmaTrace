import { test, expect } from '@playwright/test';

test.describe('PharmaTrace Admin Governance Workflow', () => {
  test('Admin logs in, inspects system settings, forms gallery, schema builder, and user directory', async ({ page }) => {
    // 1. Authenticate as Admin
    await page.goto('/login');
    await page.fill('input[type="email"]', 'admin@pharmatrace.com');
    await page.fill('input[type="password"]', 'Password@123');
    await page.click('button[type="submit"]');

    // 2. Arrive at Dashboard
    await expect(page).toHaveURL(/.*\/dashboard/);
    await expect(page.locator('text=Operational Session Context')).toBeVisible();

    // 3. Inspect System Settings (/admin/settings)
    await page.goto('/admin/settings');
    await expect(page).toHaveURL(/.*\/admin\/settings/);
    await expect(page.locator('text=GLOBAL SUPPLY CHAIN ARCHITECTURE')).toBeVisible();
    await expect(page.locator('text=GS1 Logistics & System Configuration')).toBeVisible();

    // Verify GS1 SSCC Card
    await expect(page.locator('#companyPrefix')).toBeVisible();
    await expect(page.locator('#extensionDigit')).toBeVisible();
    await expect(page.locator('text=Synthesized SSCC-18 Syntax Preview')).toBeVisible();
    await expect(page.locator('text=Valid GS1 Structure')).toBeVisible();

    // Verify System Governance Card
    await expect(page.locator('text=System Governance & Operational Controls')).toBeVisible();
    await expect(page.locator('text=Application Instance Name')).toBeVisible();
    await expect(page.locator('text=Default System Timezone')).toBeVisible();
    await expect(page.locator('text=Operational Maintenance Mode')).toBeVisible();
    await expect(page.locator('text=PostgreSQL Atomic Audit Trail')).toBeVisible();
    await expect(page.locator('text=Enforced (RPC)')).toBeVisible();

    // 4. Inspect Forms Gallery (/admin/forms)
    await page.goto('/admin/forms');
    await expect(page).toHaveURL(/.*\/admin\/forms/);
    await expect(page.locator('text=REGULATORY ATTRIBUTE DEFINITIONS')).toBeVisible();
    await expect(page.locator('text=Traceability Form Schemas')).toBeVisible();
    await expect(page.locator('text=PharmaTrace Standard Form')).toBeVisible();
    await expect(page.locator('text=Active').first()).toBeVisible();

    // 5. Navigate to Form Builder (/admin/forms/builder/[id])
    const manageBuilderBtn = page.locator('button:has-text("Manage Form Builder")').first();
    await expect(manageBuilderBtn).toBeVisible();
    await manageBuilderBtn.click();

    await expect(page).toHaveURL(/.*\/admin\/forms\/builder\/.+/);
    await expect(page.locator('text=SCHEMA ARCHITECTURE STUDIO')).toBeVisible({ timeout: 20000 });
    await expect(page.locator('text=Forms Gallery')).toBeVisible();

    // 6. Inspect Master Data Studio (/admin/master-data)
    await page.goto('/admin/master-data');
    await expect(page).toHaveURL(/.*\/admin\/master-data/);
    await expect(page.locator('text=ENTERPRISE MASTER DATA')).toBeVisible();
    await expect(page.locator('text=Master Data & Unit Configuration')).toBeVisible();

    // 7. Inspect User Directory (/admin/users)
    await page.goto('/admin/users');
    await expect(page).toHaveURL(/.*\/admin\/users/);
    await expect(page.locator('text=SECURITY & ACCESS CONTROL')).toBeVisible();
    await expect(page.locator('text=User Clearance & Personnel')).toBeVisible();

    // Verify Overview StatCards
    await expect(page.locator('text=Total Registered')).toBeVisible();
    await expect(page.locator('text=Active Clearances')).toBeVisible();
    await expect(page.getByText('Administrators', { exact: true })).toBeVisible();

    // Verify Table & Operator rows
    const userTable = page.locator('table');
    await expect(userTable).toBeVisible();
    await expect(page.locator('text=admin@pharmatrace.com')).toBeVisible();
    await expect(page.locator('text=worker@pharmatrace.com')).toBeVisible();
  });
});
