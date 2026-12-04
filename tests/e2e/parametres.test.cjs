// Paramètres : enregistrement, erreurs, démonstration.
const { chromium } = require('playwright');
const { sql, wipe, reporter, watch, login } = require('./helpers.cjs');
const [BASE, OUT] = process.argv.slice(2);
const { check, finish } = reporter();

(async () => {
  wipe();
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const issues = watch(page);
  await login(page, BASE, '/parametres');
  await page.getByLabel("Nom de l'association").waitFor();

  await page.getByLabel("Nom de l'association").fill('  Association   Iqra  ');
  await page.getByLabel('Adresse', { exact: true }).fill('14 rue des Écoles');
  await page.getByLabel('Code postal').fill('69100');
  await page.getByLabel('Ville').fill('Villeurbanne');
  await page.getByLabel('N° RNA').fill('W691234567');
  const comptes = page.locator('#comptes');
  check('the three accounts are listed', (await comptes.getByLabel('Nom du compte').count()) === 3);
  await comptes.getByLabel('Solde de départ').nth(0).fill('18 500,25');
  await comptes.getByLabel('Solde de départ').nth(1).fill('-150,50');
  await comptes.getByLabel('Solde de départ').nth(2).fill('abc');
  await page.getByLabel("Email de l'association").fill('pas-un-email');
  check('no save button: changes are saved by themselves', (await page.getByRole('button', { name: 'Enregistrer' }).count()) === 0);
  await page.getByText("Cette adresse email n'est pas valide.").waitFor();
  await page.getByText('Pas enregistré : voir le message en bas').waitFor();
  check('a bad email and a bad amount are refused next to their fields, nothing saved', sql('select count(*) from settings') === '0' && sql('select sum(opening_balance_cents) from accounts') === '0' && await comptes.getByText(/montant n'est pas valide/).isVisible());

  await page.getByLabel("Email de l'association").fill('tresorerie@exemple.fr');
  await comptes.getByLabel('Solde de départ').nth(2).fill('320');
  await comptes.getByLabel('Nom du compte').nth(2).fill('  Caisse   espèces ');
  await page.getByText('Modifications enregistrées').waitFor();
  check('settings saved, normalised, negative opening balance accepted',
    sql("select association_name || '|' || city || '|' || rna || '|' || email from settings") === 'Association Iqra|Villeurbanne|W691234567|tresorerie@exemple.fr'
      && sql("select string_agg(name || '=' || opening_balance_cents, ',' order by position) from accounts") === 'Banque Postale=1850025,Crédit Mutuel=-15050,Caisse espèces=32000',
    sql("select string_agg(name || '=' || opening_balance_cents, ',' order by position) from accounts"));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  check('the home page total starts from the opening balances', (await page.locator('section[aria-label="Soldes"] .sr-only').first().textContent()).replace(/\s/g, ' ') === '18 669,75 €');
  sql("update accounts set name = 'Caisse' where id = 'acc_caisse'");
  await page.goto(BASE + '/parametres', { waitUntil: 'networkidle' });
  check('receipt header preview follows the form', await page.getByLabel("Aperçu de l'en-tête des reçus").getByText('69100 Villeurbanne').isVisible());

  await page.getByLabel("Nom de l'association").fill('   ');
  await page.getByText("Indiquez le nom de l'association.").waitFor();
  check('a blank association name is refused', sql('select association_name from settings') === 'Association Iqra');
  await page.getByLabel("Nom de l'association").fill('Association Iqra');
  await page.getByText('Modifications enregistrées').waitFor();

  // Le bug signalé : on tape un solde de départ puis on change tout de suite de rubrique.
  await comptes.getByLabel('Solde de départ').nth(1).fill('4 200');
  await page.getByRole('link', { name: 'Accueil' }).first().click();
  await page.waitForURL(BASE + '/');
  await page.waitForTimeout(1500);
  check('an opening balance typed just before leaving the page is saved', sql("select opening_balance_cents from accounts where id = 'acc_credit_mutuel'") === '420000');
  await page.goto(BASE + '/parametres', { waitUntil: 'networkidle' });

  check('no fiscal receipt option on the page, and the flag stays off in the database', (await page.getByText('Reçu fiscal pour les dons').count()) === 0 && sql('select fiscal_receipts_enabled from settings') === 'f');
  check('no more cheque reminder section', (await page.getByText('Rappels de chèques').count()) === 0);
  sql('update accounts set opening_balance_cents = 0');

  // Démonstration : chargement dans une base vide, puis fin avec le mot de confirmation.
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: 'Charger les données de démonstration' }).click();
  await page.getByText('Les données de démonstration sont chargées.').waitFor({ timeout: 60000 });
  check('demo loaded: movements, slips and transfers created, demo mode on', Number(sql('select count(*) from transactions')) > 30 && Number(sql('select count(*) from transfers')) >= 3 && sql('select demo_mode from settings') === 't');
  await page.reload({ waitUntil: 'networkidle' });
  check('demo banner visible', await page.getByText('Mode démonstration.').isVisible());

  await page.getByRole('button', { name: 'Terminer la démonstration…' }).click();
  const dialog = page.locator('dialog[open]');
  await dialog.getByLabel('Pour confirmer, saisissez EFFACER').fill('effacé');
  await dialog.getByRole('button', { name: 'Tout effacer' }).click({ force: true });
  await page.waitForTimeout(500);
  check('a wrong confirmation word erases nothing', Number(sql('select count(*) from transactions')) > 30);
  await dialog.getByLabel('Pour confirmer, saisissez EFFACER').fill('EFFACER');
  await dialog.getByRole('button', { name: 'Tout effacer' }).click();
  await page.getByText("La démonstration est terminée").waitFor({ timeout: 60000 });
  check('ending the demo wipes movements, transfers and receipts, keeps categories and accounts',
    sql("select (select count(*) from transfers) + (select count(*) from transactions) + (select count(*) from receipts)") === '0' && sql("select count(*) from categories where id like 'cat_defaut_%'") === '19' && sql('select count(*) from accounts where archived_at is null') === '3' && sql('select demo_mode from settings') === 'f');

  const phone = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const mobile = await phone.newPage();
  await login(mobile, BASE, '/parametres');
  await mobile.getByLabel("Nom de l'association").waitFor();
  const overflow = await mobile.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check('phone: no horizontal overflow', overflow <= 0, `overflow=${overflow}`);
  check('no console error', issues.length === 0, issues.join(' | '));
  await browser.close();
  finish();
})().catch((error) => { console.error(error); process.exit(1); });
