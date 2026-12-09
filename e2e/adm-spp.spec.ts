import { expect, test } from '@playwright/test';

test.describe('Adm SPP Yayasan Trubus Iman E2E', () => {
  test('pencarian BSIVA publik dan pratinjau/unduh kwitansi PDF resmi Trubus Iman', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(
      page.getByRole('heading', { name: /Portal Administrasi & Verifikasi Pembayaran SPP/i })
    ).toBeVisible();

    const searchInput = page.getByLabel('Cari Nomor BSIVA atau Nama Santri');
    await searchInput.fill('90012026001');

    await expect(page.getByText('Muhammad Rifqi Al-Fatih')).toBeVisible();

    await page.getByRole('button', { name: /Kwitansi PDF/i }).first().click();
    await expect(page.getByRole('dialog', { name: /Pratinjau Kwitansi Resmi/i })).toBeVisible();
    await expect(page.getByText(/Yayasan Trubus Iman/i).first()).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Unduh PDF Resmi/i }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/^Kwitansi_SPP_Trubus_Iman_.*\.pdf$/);
  });

  test('alur autentikasi dasbor admin terproteksi', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: /Masuk Admin/i }).click();
    const adminSection = page.locator('#dasbor-admin');
    await expect(adminSection).toBeVisible();

    const passInput = adminSection.locator('input[type="password"]');
    await expect(passInput).toBeVisible();
  });
});
