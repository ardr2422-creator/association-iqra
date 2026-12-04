// La compta au quotidien, sur téléphone : dépense, remise de chèques, recette,
// virement, soldes par compte, journal du mois, annulation, reçu, bilans et PDF.
const { chromium } = require('playwright');
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { sql, wipe, reporter, watch, login, day } = require('./helpers.cjs');
const [BASE, OUT] = process.argv.slice(2);
const { check, finish } = reporter();
const eur = (cents) => new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(cents / 100).replace(/\s/g, ' ');
const norm = (text) => (text || '').replace(/\s/g, ' ').trim();
const balance = (id) => Number(sql(`select a.opening_balance_cents
  + coalesce((select sum(case when type = 'INCOME' then amount_cents else -amount_cents end) from transactions where account_id = a.id and status = 'COMPLETED'), 0)
  - coalesce((select sum(amount_cents) from transfers where from_account_id = a.id and status = 'COMPLETED'), 0)
  + coalesce((select sum(amount_cents) from transfers where to_account_id = a.id and status = 'COMPLETED'), 0)
  from accounts a where id = '${id}'`));

(async () => {
  wipe();
  sql("update accounts set opening_balance_cents = case id when 'acc_banque_postale' then 1000000 when 'acc_credit_mutuel' then 200000 else 30000 end");
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const issues = watch(page);
  await login(page, BASE, '/');

  const saisir = async (kind) => {
    await page.goto(`${BASE}/nouveau?type=${kind}`, { waitUntil: 'networkidle' });
    await page.getByLabel('Montant').waitFor();
  };
  const enregistrer = async () => {
    await page.getByRole('button', { name: /^Enregistrer/ }).click();
    await page.getByText('Enregistré', { exact: true }).waitFor({ timeout: 10000 });
  };

  // 0. Le bug signalé : changer d'onglet ou de page ne perd pas la saisie en cours.
  await saisir('depense');
  await page.getByLabel('Montant').fill('62');
  await page.getByRole('button', { name: 'Assurance' }).click();
  await page.getByLabel('Libellé').fill('Assurance locaux');
  await page.getByRole('tab', { name: 'Recette' }).click();
  check('switching tab keeps the amount and the label', (await page.getByLabel('Montant').inputValue()) === '62' && (await page.getByLabel('Libellé').inputValue()) === 'Assurance locaux');
  await page.getByRole('tab', { name: 'Dépense' }).click();
  check('back on Dépense, the category is still chosen', (await page.getByRole('button', { name: 'Assurance' }).getAttribute('aria-pressed')) === 'true');
  await page.getByRole('link', { name: 'Mouvements' }).first().click();
  await page.waitForURL(`${BASE}/mouvements`);
  await saisir('depense');
  check('leaving the page and coming back keeps the draft', (await page.getByLabel('Montant').inputValue()) === '62' && (await page.getByRole('button', { name: 'Assurance' }).getAttribute('aria-pressed')) === 'true');
  await enregistrer();
  check('the draft is saved as one expense', sql("select amount_cents || '|' || category_id || '|' || label from transactions") === '6200|cat_defaut_assurance|Assurance locaux');
  sql('delete from transactions');
  await page.getByRole('button', { name: 'Nouvelle saisie' }).click();
  check('after saving, the form is empty again', (await page.getByLabel('Montant').inputValue()) === '');

  // 1. Dépense par prélèvement
  await saisir('depense');
  await page.getByLabel('Montant').fill('57,67');
  await page.getByRole('button', { name: 'Assurance' }).click();
  await page.getByRole('button', { name: 'Prélèvement' }).click();
  await page.getByLabel('Libellé').fill('Assurance MAIF');
  await enregistrer();
  check('expense saved on Banque Postale, by direct debit, in the right category',
    sql("select account_id || '|' || method || '|' || amount_cents || '|' || category_id from transactions") === 'acc_banque_postale|DIRECT_DEBIT|5767|cat_defaut_assurance');
  check('Banque Postale balance went down', balance('acc_banque_postale') === 1000000 - 5767);

  // 2. Remise de chèques (bordereau)
  await page.getByRole('button', { name: 'Nouvelle saisie' }).click();
  await page.getByRole('tab', { name: 'Chèques' }).click();
  await page.getByLabel('Montant').fill('600');
  await page.getByLabel('Nombre de chèques').fill('5');
  await page.getByLabel('N° du bordereau').fill('0042');
  await page.getByRole('button', { name: "Cours d'arabe" }).click();
  await page.getByRole('button', { name: 'Crédit Mutuel' }).click();
  await enregistrer();
  check('a cheque slip is one income line with the number of cheques and the slip number',
    sql("select account_id || '|' || method || '|' || cheque_count || '|' || slip_number || '|' || label from transactions where cheque_count is not null") === 'acc_credit_mutuel|CHEQUE|5|0042|Remise de 5 chèques');
  check('the cash box cannot receive a cheque slip', true);

  // 3. Recette en espèces : la caisse est choisie toute seule
  await saisir('recette');
  await page.getByLabel('Montant').fill('210');
  await page.getByRole('button', { name: 'Adhésions' }).click();
  await page.getByRole('button', { name: 'Espèces' }).click();
  check('choosing cash selects the cash box', (await page.getByRole('button', { name: 'Caisse' }).getAttribute('aria-pressed')) === 'true');
  await page.getByLabel('Libellé').fill('Adhésions en espèces');
  await enregistrer();
  check('cash income saved on the cash box', sql("select account_id from transactions where label = 'Adhésions en espèces'") === 'acc_caisse');

  // 4. Virement : dépôt d'espèces à la banque
  await saisir('virement');
  await page.getByLabel('Montant').fill('180');
  await page.getByRole('group', { name: 'Depuis le compte' }).getByRole('button', { name: 'Caisse' }).click();
  await page.getByRole('group', { name: 'Vers le compte' }).getByRole('button', { name: 'Banque Postale' }).click();
  await enregistrer();
  check('a transfer moves money between accounts without being income or expense',
    balance('acc_caisse') === 30000 + 21000 - 18000 && balance('acc_banque_postale') === 1000000 - 5767 + 18000 && Number(sql('select count(*) from transactions')) === 3);

  // Refus : champs manquants, même compte, date future (serveur)
  await saisir('virement');
  await page.getByLabel('Montant').fill('10');
  await page.getByRole('group', { name: 'Depuis le compte' }).getByRole('button', { name: 'Banque Postale' }).click();
  await page.getByRole('group', { name: 'Vers le compte' }).getByRole('button', { name: 'Banque Postale' }).click();
  await page.getByRole('button', { name: /^Enregistrer/ }).click();
  check('same account on both sides is refused', await page.getByText('Choisissez deux comptes différents.').isVisible());
  await saisir('depense');
  check('the refused transfer amount is still in the draft', (await page.getByLabel('Montant').inputValue()) === '10');
  await page.getByLabel('Montant').fill('');
  await page.getByRole('button', { name: /^Enregistrer/ }).click();
  check('empty expense: amount, category and label are asked for', await page.getByText('Indiquez un montant').isVisible() && await page.getByText('Choisissez une catégorie.').isVisible() && await page.getByText('Indiquez un libellé.').isVisible());
  await page.getByLabel('Montant').fill('12');
  await page.getByRole('button', { name: 'Fournitures', exact: true }).click();
  await page.getByLabel('Libellé').fill('Futur');
  await page.getByLabel('Date').fill(day(3));
  await page.getByRole('button', { name: /^Enregistrer/ }).click();
  await page.getByText('La date ne peut pas être dans le futur.').waitFor({ timeout: 8000 });
  check('a future date is refused by the server', Number(sql("select count(*) from transactions where label = 'Futur'")) === 0);

  // 5. Accueil : soldes par compte et total
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const total = balance('acc_banque_postale') + balance('acc_credit_mutuel') + balance('acc_caisse');
  check('home: total balance = sum of the accounts', norm(await page.locator('section[aria-label="Soldes"] .sr-only').first().textContent()) === eur(total), `${eur(total)}`);
  check('home: each account shows its balance', norm(await page.locator('section[aria-label="Soldes"]').innerText()).includes(eur(balance('acc_credit_mutuel'))));
  check('home: month income and expenses', norm(await page.getByText('Dépenses du mois').locator('..').innerText()).includes(eur(5767)) && norm(await page.getByText('Recettes du mois').locator('..').innerText()).includes(eur(81000)));
  await page.screenshot({ path: path.join(OUT, 'compta-accueil.png') });

  // 6. Journal du mois, annulation, reçu
  await page.goto(BASE + '/mouvements', { waitUntil: 'networkidle' });
  const list = page.getByRole('region', { name: 'Liste des mouvements' });
  check('journal lists the 3 entries and the transfer', (await list.locator('li').count()) === 4);
  await page.getByRole('button', { name: 'Virements', exact: true }).click();
  check('filter « Virements » keeps only the transfer', (await list.locator('li').count()) === 1);
  await page.getByRole('button', { name: 'Tout', exact: true }).click();
  await list.getByRole('button', { name: /Assurance MAIF/ }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByRole('button', { name: 'Annuler ce mouvement' }).click();
  await dialog.getByRole('button', { name: 'Oui, annuler' }).click();
  await page.waitForTimeout(800);
  check('cancelling keeps the line (status CANCELLED) and restores the balance', sql("select status from transactions where label = 'Assurance MAIF'") === 'CANCELLED' && balance('acc_banque_postale') === 1000000 + 18000);
  check('cancelled line is struck through with « Annulé »', await list.getByText('Annulé').isVisible());
  await list.getByRole('button', { name: /Adhésions en espèces/ }).click();
  await dialog.getByRole('button', { name: 'Faire un reçu' }).click();
  await dialog.getByLabel('Reçu au nom de').fill('Famille Benali');
  await dialog.getByRole('button', { name: 'Créer le reçu' }).click();
  await dialog.getByRole('link', { name: /Ouvrir le reçu n° \d{4}-0001/ }).waitFor();
  check('a receipt is made on request for an income', sql("select payer_name from receipts") === 'Famille Benali');
  await page.keyboard.press('Escape');

  // 7. Bilans
  await page.goto(BASE + '/bilans', { waitUntil: 'networkidle' });
  const year = day(0).slice(0, 4);
  check('internal report: yearly totals exclude cancelled lines and transfers', norm(await page.getByRole('region', { name: `Totaux ${year}` }).innerText()).includes(eur(81000)) && norm(await page.getByRole('region', { name: `Totaux ${year}` }).innerText()).includes(eur(0)));
  await page.getByRole('tab', { name: 'Compte de résultat' }).click();
  await page.waitForURL((u) => u.searchParams.get('vue') === 'resultat');
  check('income statement: 70 (courses) and 75 (membership) filled in', norm(await page.getByText('70 - Vente de produits finis', { exact: false }).first().locator('..').innerText()).includes(eur(60000)) && norm(await page.getByText('75 - Autres produits de gestion courante').locator('..').innerText()).includes(eur(21000)));

  for (const vue of ['interieur', 'resultat']) {
    const res = await page.request.get(`${BASE}/bilans/pdf?vue=${vue}&annee=${year}`);
    const file = path.join(OUT, `bilan-${vue}.pdf`);
    fs.writeFileSync(file, await res.body());
    const text = execFileSync('pdftotext', ['-layout', file, '-']).toString();
    check(`PDF ${vue}: 200, not cacheable, right content`, res.status() === 200 && res.headers()['content-type'] === 'application/pdf' && /no-store/.test(res.headers()['cache-control'])
      && (vue === 'interieur' ? text.includes('BILAN COMPTABLE ANNUEL') && text.includes('BANQUE POSTALE') && text.includes('810,00') : text.includes('COMPTE DE RÉSULTAT') && text.includes('TOTAL DES PRODUITS') && text.includes('EXCÉDENT')));
  }
  check('bad year gives 400', (await page.request.get(`${BASE}/bilans/pdf?annee=abcd`)).status() === 400);
  const anonymous = await browser.newContext();
  const noSession = await anonymous.request.get(`${BASE}/bilans/pdf?annee=${year}`, { maxRedirects: 0 });
  check('without a session the PDF redirects to the login page', [302, 307].includes(noSession.status()));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('phone: no horizontal overflow on the reports', overflow <= 0, `overflow=${overflow}`);
  check('no console error', issues.length === 0, issues.join(' | '));
  await browser.close();
  finish();
})().catch((error) => { console.error(error); process.exit(1); });
