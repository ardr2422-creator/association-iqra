// Aperçu téléphone : depuis l'ordinateur, l'application dans un cadre de 390 px.
const { chromium } = require('playwright');
const { reporter, watch, login, wipe } = require('./helpers.cjs');
const [BASE, OUT] = process.argv.slice(2);
const { check, finish } = reporter();

(async () => {
  wipe();
  const browser = await chromium.launch();
  const anonymous = await browser.newPage();
  await anonymous.goto(BASE + '/apercu');
  check('without a session the preview redirects to the login page', anonymous.url().includes('/connexion'), anonymous.url());

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  const issues = watch(page);
  await login(page, BASE, '/');
  await page.getByRole('link', { name: 'Aperçu téléphone' }).click();
  await page.waitForURL(BASE + '/apercu');
  const frame = page.frameLocator('iframe[title="Ikra compta sur téléphone"]');
  await frame.getByRole('link', { name: 'Nouvelle saisie' }).first().waitFor();
  const width = await page.locator('iframe').evaluate((el) => el.getBoundingClientRect().width);
  check('the app is shown at phone width, with the bottom tab bar', width === 390 && await frame.getByRole('link', { name: 'Nouvelle saisie' }).first().isVisible(), `width=${width}`);
  const response = await page.request.get(BASE + '/');
  const headers = response.headers();
  check('framing allowed only from the app itself', headers['x-frame-options'] === 'SAMEORIGIN' && headers['content-security-policy'].includes("frame-ancestors 'self'"));
  const pdf = await page.request.get(BASE + '/bilans/pdf?annee=2026&vue=interieur');
  check('PDFs still refuse any frame', (pdf.headers()['content-security-policy'] || '').includes("frame-ancestors 'none'"));
  await page.screenshot({ path: `${OUT}/apercu-telephone.png` });
  await page.getByRole('link', { name: 'Version ordinateur' }).click();
  await page.waitForURL(BASE + '/');
  check('back to the desktop version', await page.getByRole('link', { name: 'Aperçu téléphone' }).isVisible());
  check('no console error', issues.length === 0, issues.join(' | '));
  await browser.close();
  finish();
})().catch((error) => { console.error(error); process.exit(1); });
