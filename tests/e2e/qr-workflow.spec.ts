import { test, expect } from '@playwright/test';

test.describe('PharmaTrace QR & SSCC Generation Workflow', () => {
  test('Worker logs in, generates GS1 QR with auto-calculated Net Weight, inspects redesigned label, and views history', async ({ page }) => {
    // 1. Authenticate as Worker
    await page.goto('/login');
    await page.fill('input[type="email"]', 'worker@pharmatrace.com');
    await page.fill('input[type="password"]', 'Password@123');
    await page.click('button[type="submit"]');

    // 2. Arrive at Dashboard
    await expect(page).toHaveURL(/.*\/dashboard/);
    await expect(page.locator('text=Operational Session Context')).toBeVisible();

    // 3. Navigate to Worker QR Generation Page
    await page.goto('/worker/qr');
    await expect(page).toHaveURL(/.*\/worker\/qr/);
    await expect(page.locator('text=OPERATIONAL DISPATCH')).toBeVisible();
    await expect(page.locator('text=Generate Traceability QR & SSCC')).toBeVisible();

    // 4. Detect Master-Data-Driven Form vs Pre-Migration Fallback Form
    const isMasterMode = (await page.locator('#product_select').count()) > 0;

    if (isMasterMode) {
      // Verify Unit & WH Format & Dependent Dropdowns
      await expect(page.locator('#unit_select')).toBeVisible();
      await expect(page.locator('#wh_format_select')).toBeVisible();
      await expect(page.locator('#product_select')).toBeVisible();
      await expect(page.locator('#batch_select')).toBeVisible();
      await expect(page.locator('#license_select')).toBeVisible();

      // Select first valid Product, Batch, License, WH Format
      const productOpts = page.locator('#product_select option:not([disabled])');
      if ((await productOpts.count()) > 0) {
        const val = await productOpts.first().getAttribute('value');
        if (val) await page.selectOption('#product_select', val);
      }

      // CAS No. should auto-populate
      await expect(page.locator('#cas_no_auto')).not.toHaveValue('');

      // Select first Batch
      const batchOpts = page.locator('#batch_select option:not([disabled])');
      await expect(batchOpts.first()).toBeAttached({ timeout: 10000 });
      const batchVal = await batchOpts.first().getAttribute('value');
      if (batchVal) await page.selectOption('#batch_select', batchVal);

      // Mfg. Date & Expiry Date should auto-populate from Batch Master
      await expect(page.locator('#mfg_date_auto')).not.toHaveValue('');
      await expect(page.locator('#expiry_date_auto')).not.toHaveValue('');

      // Select License & WH Format if not already defaulted
      if (!(await page.locator('#license_select').inputValue())) {
        const licVal = await page.locator('#license_select option:not([disabled])').first().getAttribute('value');
        if (licVal) await page.selectOption('#license_select', licVal);
      }
      if (!(await page.locator('#wh_format_select').inputValue())) {
        const whVal = await page.locator('#wh_format_select option:not([disabled])').first().getAttribute('value');
        if (whVal) await page.selectOption('#wh_format_select', whVal);
      }

      // Enter Gross & Tare Weight; verify Net Weight auto-calculates and is read-only
      await expect(page.locator('#net_weight')).toBeDisabled();
      await page.fill('#gross_weight', '28.44');
      await page.fill('#tare_weight', '3.44');
      await expect(page.locator('#net_weight')).toHaveValue('25.00');
    } else {
      // Pre-migration fallback schema verification
      await expect(page.locator('#product_name')).toBeVisible();
      await expect(page.locator('#batch_no')).toBeVisible();

      await page.fill('#product_name', 'Amoxicillin Trihydrate IP');
      await page.fill('#batch_no', 'AMX-2026-9901');
      await page.fill('#license_no', 'MFG-DL-88219/26');
      await page.fill('#cas_no', '61336-70-7');
      await page.fill('#mfg_date', '2026-03-01');
      await page.fill('#retest_expiry_date', '2028-02-28');
      await page.fill('#container_no', 'CNTR-0042');
      await page.fill('#country_of_origin', 'India');
      await page.fill('#storage', 'Store below 25°C in a dry place');
      await page.fill('#manufactured_by', 'PharmaTrace Laboratories Ltd.');

      const mfgAddr = page.locator('#manufacturer_address');
      if ((await mfgAddr.count()) > 0) {
        await mfgAddr.fill('Plot 12, Industrial Area, Phase II, Chandigarh, India');
      }

      // Weight fields: Net Weight must be read-only and auto-calculated
      await expect(page.locator('#net_weight')).toBeDisabled();
      await page.fill('#gross_weight', '27');
      await page.fill('#tare_weight', '2');
      await expect(page.locator('#net_weight')).toHaveValue('25.00');
    }

    // 6. Submit Generation Form
    await page.click('button:has-text("Generate Traceability QR")');

    // 7. Verify Stage 2 Result View
    await expect(page.locator('text=TRACEABILITY RECORD CONFIRMED')).toBeVisible({ timeout: 15000 });
    await expect(page.locator('text=GS1 Serialization Complete')).toBeVisible();
    await expect(page.locator('text=Immutable')).toBeVisible();

    // Verify PRC & SSCC format
    const prcLocator = page.locator('text=/PRC-[A-Z0-9]+-\\d+/').first();
    await expect(prcLocator).toBeVisible();

    // Verify Redesigned 800px GS1 Physical Label Rendering Canvas
    await expect(page.locator('text=Standard Physical Label Preview')).toBeVisible();
    const label = page.locator('[data-testid="pharma-label"]');
    await expect(label).toBeVisible();
    await expect(label.locator('[data-testid="label-qr-svg"] svg')).toBeVisible();
    await expect(label).toContainText('Product Reference Code:');
    await expect(label).toContainText('25.00');

    // Verify Action Buttons
    await expect(page.locator('text=Download PNG')).toBeVisible();
    await expect(page.locator('text=Print Label')).toBeVisible();
    await expect(page.locator('text=Audit Entry')).toBeVisible();

    // Multi-container continuation verification when in Master Mode
    if (isMasterMode) {
      const nextBtn = page.locator('button:has-text("Next Container")');
      await expect(nextBtn).toBeVisible();
      await nextBtn.click();
      await expect(page.locator('#container_no')).toBeVisible();
      await expect(page.locator('#gross_weight')).toHaveValue('');
    }

    // 8. Navigate to QR History
    await page.goto('/history');
    await expect(page).toHaveURL(/.*\/history/);
    await expect(page.locator('text=AUDIT TRAIL & COMPLIANCE LEDGER')).toBeVisible();
    await expect(page.locator('text=Traceability Record History')).toBeVisible();

    // Verify that the table contains generated rows
    const historyTable = page.locator('table');
    await expect(historyTable).toBeVisible();

    // 9. Click on the first row's "Inspect" action to view record detail
    const firstRowLink = page.locator('table tbody tr a').first();
    await firstRowLink.click();

    // 10. Verify Detail Page (/history/[id])
    await expect(page).toHaveURL(/.*\/history\/.+/);
    await expect(page.locator('text=SERIALIZATION AUDIT RECORD')).toBeVisible({ timeout: 25000 });
    await expect(page.locator('text=Logistics Unit (SSCC-18)')).toBeVisible({ timeout: 25000 });
    await expect(page.locator('text=Standard GS1 Physical Label Rendering')).toBeVisible({ timeout: 25000 });
    await expect(page.locator('[data-testid="pharma-label"]')).toBeVisible({ timeout: 25000 });
  });
});
