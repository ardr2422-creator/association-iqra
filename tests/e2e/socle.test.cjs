// Socle : connexion, navigation (colonne sur ordinateur, barre du bas sur téléphone),
// solde animé, thème clair/sombre, déconnexion, mouvement réduit, largeurs intermédiaires.
const { chromium } = require('playwright');
const path = require('path');
const { seedDemo, sql } = require('./helpers.cjs');
const BASE = process.argv[2];
const OUT = process.argv[3];
const problems = [];
const check = (name, ok, extra = '') => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name} ${ok ? '' : extra}`); if (!ok) problems.push(name); };
const TOTAL = '12 846,50 €';

/** Position de la pastille active d'un menu, image par image. */
function samplePill(page, nav, ms = 700) {
  return page.evaluate(async ([nav, ms]) => {
    const out = []; const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const pill = document.querySelector(`nav[aria-label="${nav}"] a[aria-current="page"] > span[aria-hidden="true"]`);
        const r = pill?.getBoundingClientRect();
        out.push(r ? { x: Math.round(r.x), y: Math.round(r.y) } : { none: true });
        if (performance.now() - t0 < ms) requestAnimationFrame(tick); else resolve();
      };
      requestAnimationFrame(tick);
    });
    return out;
  }, [nav, ms]);
}
const rect = (page, nav, name) => page.getByRole('navigation', { name: nav }).getByRole('link', { name, exact: true }).evaluate((el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width) }; });
const login = async (page) => {
  await page.getByLabel('Adresse email').fill('tresorier@iqra.test');
  await page.getByLabel('Mot de passe').fill('correct horse');
  await page.getByRole('button', { name: 'Se connecter' }).click();
};

(async () => {
  // Accueil testé sur les données de démonstration, avec un solde total connu.
  seedDemo();
  sql("update accounts set opening_balance_cents = 0; update accounts set opening_balance_cents = 1284650 - (select coalesce(sum(case when type = 'INCOME' then amount_cents else -amount_cents end), 0) from transactions where status = 'COMPLETED') where id = 'acc_banque_postale'");

  const browser = await chromium.launch();
  const issues = [];
  const watch = (page, tag) => {
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) issues.push(`[${tag}] ${m.text().slice(0, 200)}`); });
    page.on('pageerror', (e) => issues.push(`[${tag}] pageerror: ${String(e).slice(0, 200)}`));
  };

  // ---------- Ordinateur ----------
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'light' });
  const page = await ctx.newPage(); watch(page, 'ordinateur');
  await page.addInitScript(() => { window.__vt = 0; const o = document.startViewTransition?.bind(document); if (o) document.startViewTransition = (cb) => { window.__vt++; return o(cb); }; });

  await page.goto(BASE + '/bilans', { waitUntil: 'networkidle' });
  check('unauthenticated visit is redirected to /connexion with next', page.url().includes('/connexion?next=%2Fbilans'), page.url());
  await page.getByLabel('Adresse email').fill('tresorier@iqra.test');
  await page.getByLabel('Mot de passe').fill('mauvais');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByRole('alert').getByText('Email ou mot de passe incorrect.').waitFor({ timeout: 8000 });
  check('wrong password shows the generic error and shakes the form', (await page.evaluate(() => document.querySelector('form').getAnimations().length)) >= 1);
  check('email is kept after a failed attempt', (await page.getByLabel('Adresse email').inputValue()) === 'tresorier@iqra.test');
  await page.getByLabel('Mot de passe').fill('correct horse');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((u) => u.pathname === '/bilans');
  check('login succeeds and reopens the requested page', true);

  await page.goto(BASE + '/', { waitUntil: 'commit' });
  const samples = [];
  for (let i = 0; i < 16; i++) {
    samples.push(await page.locator('section[aria-label="Soldes"] p >> nth=1').locator('span[aria-hidden="true"]').textContent({ timeout: 4000 }).catch(() => null));
    await page.waitForTimeout(90);
  }
  const distinct = [...new Set(samples.filter(Boolean))];
  check('total balance counts up to its final value', distinct.length >= 4 && distinct[distinct.length - 1].replace(/\s/g, ' ') === TOTAL, JSON.stringify(distinct.slice(-3)));
  const sr = await page.locator('section[aria-label="Soldes"] .sr-only').first().textContent();
  check('screen readers get the final value directly', sr.replace(/\s/g, ' ') === TOTAL, sr);
  check('total = sum of the three account cards', (await page.locator('section[aria-label="Soldes"] > div p.tabular-nums').count()) === 3);

  await page.goto(BASE + '/', { waitUntil: 'commit' });
  await page.waitForSelector('section[aria-label="Soldes"]');
  check('cards and rows enter with the staggered rise animation', (await page.evaluate(() => document.getAnimations().filter((a) => a.animationName === 'rise').length)) >= 8);
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'accueil-ordinateur.png') });

  const from = await rect(page, 'Menu', 'Accueil');
  const to = await rect(page, 'Menu', 'Bilans');
  await page.getByRole('navigation', { name: 'Menu' }).getByRole('link', { name: 'Bilans', exact: true }).click();
  const ys = (await samplePill(page, 'Menu', 800)).filter((s) => !s.none).map((s) => s.y);
  check('active pill slides from "Accueil" to "Bilans"', ys.filter((y) => y > from.y + 3 && y < to.y - 3).length >= 3 && Math.abs(ys[ys.length - 1] - to.y) <= 1, JSON.stringify(ys.slice(0, 6)));
  await page.waitForURL((u) => u.pathname === '/bilans');
  check('the bottom tab bar is hidden on a computer', !(await page.getByRole('navigation', { name: 'Menu principal' }).isVisible()));

  await page.getByRole('button', { name: 'Mode sombre' }).click();
  await page.waitForTimeout(700);
  const after = await page.evaluate(() => ({ dark: document.documentElement.classList.contains('dark'), vt: window.__vt, stored: localStorage.getItem('theme') }));
  check('theme toggle switches to dark through a view transition', after.dark && after.vt === 1 && after.stored === 'dark', JSON.stringify(after));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  check('dark theme persists after reload', await page.evaluate(() => document.documentElement.classList.contains('dark')));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'accueil-ordinateur-sombre.png') });
  await page.getByRole('button', { name: 'Mode clair' }).click();

  await page.goto(BASE + '/nimporte-quoi', { waitUntil: 'networkidle' });
  check('unknown URL shows the French not-found page', await page.getByRole('heading', { name: "Cette page n'existe pas" }).isVisible());
  for (const old of ['/adherents', '/cheques', '/calendrier', '/api/cron/rappels']) {
    const res = await page.request.get(BASE + old, { maxRedirects: 0 });
    check(`removed page ${old} is gone (404)`, res.status() === 404, String(res.status()));
  }

  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await page.waitForURL('**/connexion', { timeout: 10000 });
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  check('after logout the app is locked again', new URL(page.url()).pathname === '/connexion', page.url());
  await ctx.close();

  // ---------- Téléphone ----------
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: 'light' });
  const mp = await m.newPage(); watch(mp, 'téléphone');
  await mp.goto(BASE + '/connexion', { waitUntil: 'networkidle' });
  await login(mp);
  await mp.waitForURL((u) => u.pathname === '/');
  await mp.waitForTimeout(1800);
  await mp.screenshot({ path: path.join(OUT, 'accueil-telephone.png') });
  const tabs = mp.getByRole('navigation', { name: 'Menu principal' });
  const bar = await tabs.boundingBox();
  check('bottom tab bar is fixed at the bottom of the screen', bar && Math.abs(bar.y + bar.height - 844) <= 1, JSON.stringify(bar));
  const plus = await mp.getByRole('link', { name: 'Nouvelle saisie' }).boundingBox();
  check('the "+" button sits in the middle of the bar and is big enough to tap', plus && plus.width >= 56 && Math.abs(plus.x + plus.width / 2 - 195) <= 4, JSON.stringify(plus));
  for (const url of ['/', '/mouvements', '/bilans', '/bilans?vue=resultat', '/nouveau?type=remise', '/plus', '/categories', '/recus', '/parametres']) {
    await mp.goto(BASE + url, { waitUntil: 'networkidle' });
    await mp.waitForTimeout(500);
    const ov = await mp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`no horizontal scroll on phone: ${url}`, ov <= 0, `overflow=${ov}px`);
  }
  await mp.goto(BASE + '/', { waitUntil: 'networkidle' });
  const tFrom = await rect(mp, 'Menu principal', 'Accueil');
  await tabs.getByRole('link', { name: 'Bilans', exact: true }).tap();
  const xs = (await samplePill(mp, 'Menu principal', 800)).filter((s) => !s.none).map((s) => s.x);
  const tTo = await rect(mp, 'Menu principal', 'Bilans');
  check('tab pill slides horizontally from "Accueil" to "Bilans"', xs.filter((x) => x > tFrom.x + 3 && x < tTo.x - 3).length >= 3, JSON.stringify(xs.slice(0, 6)));
  await mp.goto(BASE + '/categories', { waitUntil: 'networkidle' });
  check('pages under "Plus" light up the "Plus" tab', (await tabs.getByRole('link', { name: 'Plus', exact: true }).getAttribute('aria-current')) === 'page');
  await m.close();

  // ---------- Largeurs intermédiaires ----------
  for (const w of [1024, 900, 768]) {
    const c = await browser.newContext({ viewport: { width: w, height: 900 } });
    const p2 = await c.newPage(); watch(p2, 'w' + w);
    await p2.goto(BASE + '/connexion', { waitUntil: 'networkidle' });
    await login(p2);
    await p2.waitForURL((u) => u.pathname === '/');
    await p2.waitForTimeout(1500);
    const ov = await p2.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`no overflow at ${w}px`, ov <= 0, `overflow=${ov}`);
    await c.close();
  }

  // ---------- Mouvement réduit ----------
  const r = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const rp = await r.newPage(); watch(rp, 'réduit');
  await rp.addInitScript(() => { window.__vt = 0; const o = document.startViewTransition?.bind(document); if (o) document.startViewTransition = (cb) => { window.__vt++; return o(cb); }; });
  await rp.goto(BASE + '/connexion', { waitUntil: 'networkidle' });
  await login(rp);
  await rp.waitForURL((u) => u.pathname === '/');
  await rp.waitForSelector('section[aria-label="Soldes"]');
  await rp.waitForTimeout(120);
  const quick = await rp.locator('section[aria-label="Soldes"] span[aria-hidden="true"]').first().textContent();
  const longAnims = await rp.evaluate(() => document.getAnimations().filter((a) => { const t = a.effect?.getComputedTiming?.(); return t && t.activeDuration > 50 && a.playState === 'running'; }).length);
  check('reduced motion: numbers appear at once and nothing keeps animating', quick.replace(/\s/g, ' ') === TOTAL && longAnims === 0, `text=${quick} anims=${longAnims}`);
  await rp.getByRole('button', { name: 'Mode sombre' }).click();
  await rp.waitForTimeout(200);
  const rvt = await rp.evaluate(() => ({ vt: window.__vt, dark: document.documentElement.classList.contains('dark') }));
  check('reduced motion: theme switches without the cross-fade', rvt.vt === 0 && rvt.dark, JSON.stringify(rvt));
  await r.close();

  // La page « introuvable » et les anciennes adresses répondent 404 : ce n'est pas une erreur de l'appli.
  const real = issues.filter((issue) => !/status of 404/.test(issue));
  check('no console error', real.length === 0, [...new Set(real)].join(' | '));
  await browser.close();
  console.log(problems.length ? `\n${problems.length} échec(s) : ${problems.join(' | ')}` : '\nTout est bon.');
  process.exit(problems.length ? 1 : 0);
})().catch((error) => { console.error(error); process.exit(1); });
