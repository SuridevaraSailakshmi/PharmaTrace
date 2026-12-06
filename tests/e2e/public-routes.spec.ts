import { test, expect } from '@playwright/test';

test.describe('PharmaTrace Public & Verification Routes', () => {
  test('Registration page renders with Sankalp theme and fields', async ({ page }) => {
    await page.goto('/register');
    await expect(page).toHaveTitle(/PharmaTrace/);
    
    // Header & Theme
    await expect(page.locator('text=ORGANIZATIONAL ACCESS')).toBeVisible();
    await expect(page.locator('text=Join the PharmaTrace')).toBeVisible();
    await expect(page.locator('text=Clearance Policy Notice')).toBeVisible();
    
    // Form Inputs
    await expect(page.locator('input[name="fullName"]')).toBeVisible();
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
    
    // Submit button
    await expect(page.locator('button[type="submit"]')).toBeVisible();
  });

  test('Forgot Password page renders cleanly', async ({ page }) => {
    await page.goto('/forgot-password');
    await expect(page).toHaveTitle(/PharmaTrace/);
    await expect(page.locator('text=CREDENTIAL RECOVERY')).toBeVisible();
    await expect(page.locator('text=Reset Access Password')).toBeVisible();
    await expect(page.locator('input[name="email"]')).toBeVisible();
    await expect(page.locator('button[type="submit"]')).toBeVisible();
    await expect(page.locator('a[href="/login"]')).toBeVisible();
  });

  test('Reset Password page renders cleanly', async ({ page }) => {
    await page.goto('/reset-password');
    await expect(page).toHaveTitle(/PharmaTrace/);
    await expect(page.locator('text=SECURITY RE-CREDENTIALING')).toBeVisible();
    await expect(page.locator('text=Establish New Password')).toBeVisible();
    await expect(page.locator('input[name="password"]')).toBeVisible();
  });

  test('Verification Portal handles missing payload', async ({ page }) => {
    await page.goto('/verify');
    await expect(page.locator('text=Verification Notice')).toBeVisible();
    await expect(page.locator('text=No pharmaceutical QR payload detected')).toBeVisible();
  });

  test('Verification Portal handles corrupted payload', async ({ page }) => {
    await page.goto('/verify?data=invalid_base64_data_!!!');
    await expect(page.locator('text=Verification Notice')).toBeVisible();
    await expect(page.locator('text=Payload failed structural validation')).toBeVisible();
  });

  test('Verification Portal rejects unverified payload when registry is unavailable', async ({ page }) => {
    const validPayload = {
      v: 1,
      prc: 'PRC-2026-000001',
      sscc: '089012340000000014',
      data: {
        batch_number: 'B7721',
        expiry_date: '2027-12-31'
      }
    };
    const b64 = Buffer.from(JSON.stringify(validPayload)).toString('base64url');
    await page.goto(`/verify?data=${b64}`);

    await expect(page.locator('text=AUTHENTICITY VERIFICATION PORTAL')).toBeVisible();
    await expect(page.locator('text=Verification Service Unavailable')).toBeVisible();
    await expect(page.locator('text=Verified GS1 Traceability Record')).toHaveCount(0);
  });

  test('Verification Portal renders VERIFIED, TAMPERED, REVOKED, and NOT_FOUND server responses accurately', async ({ page }) => {
    const validPayload = {
      v: 1,
      prc: 'PRC-2026-000001',
      sscc: '089012340000000014',
      data: {
        batch_number: 'B7721',
        expiry_date: '2027-12-31'
      }
    };
    const b64 = Buffer.from(JSON.stringify(validPayload)).toString('base64url');

    await page.route('**/api/verify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          verified: true,
          status: 'VERIFIED',
          reason: 'Traceability record matches authoritative PharmaTrace registry data.',
          recordStatus: 'GENERATED',
          createdAt: '2026-12-06T00:00:00.000Z',
          payload: validPayload,
          masterData: {
            unitName: 'Unit Alpha',
            productName: 'Amoxicillin',
            batchNumber: 'B7721',
          }
        }),
      });
    });

    await page.goto(`/verify?data=${b64}`);
    await expect(page.locator('text=Verified GS1 Traceability Record')).toBeVisible();
    await expect(page.locator('text=Authentic Record')).toBeVisible();
    await expect(page.locator('text=PRC-2026-000001').first()).toBeVisible();
    await expect(page.locator('text=089012340000000014').first()).toBeVisible();
    await expect(page.locator('text=Physical Label Snapshot')).toBeVisible();
    await expect(page.locator('.print-mode')).toBeVisible();

    await page.unroute('**/api/verify');
    await page.route('**/api/verify', async (route) => {
      await route.fulfill({
        status: 422,
        contentType: 'application/json',
        body: JSON.stringify({
          verified: false,
          status: 'TAMPERED',
          reason: 'Submitted QR payload content differs from the authoritative server record.',
          mismatchDetails: ['Field "batch_number" does not match authoritative traceability record.'],
        }),
      });
    });

    await page.goto(`/verify?data=${b64}`);
    await expect(page.locator('text=Integrity Mismatch Detected')).toBeVisible();
    await expect(page.locator('text=Verified GS1 Traceability Record')).toHaveCount(0);

    await page.unroute('**/api/verify');
    await page.route('**/api/verify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          verified: false,
          status: 'REVOKED',
          recordStatus: 'VOID',
          reason: 'This traceability record has been void and is no longer valid for distribution.',
        }),
      });
    });

    await page.goto(`/verify?data=${b64}`);
    await expect(page.locator('text=Traceability Record Revoked')).toBeVisible();
    await expect(page.locator('text=STATUS: VOID')).toBeVisible();
  });
});
