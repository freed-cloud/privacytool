'use strict';
// Tests in een echte browser (Chromium). Draaien: npm install, npx playwright install chromium, npm test
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
let server, browser, ctx, page, base, fouten;

before(async () => {
  server = http.createServer((req, res) => {
    const file = path.join(ROOT, path.basename(req.url.split('?')[0]) || 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
    let body = fs.readFileSync(file, 'utf8');
    // Lokaal is er geen https; de rest van de CSP blijft gelijk
    if (file.endsWith('.html')) body = body.replace('; upgrade-insecure-requests', '');
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'text/plain' }); res.end(body);
  }).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); });
beforeEach(async () => {
  ctx = await browser.newContext({ locale: 'nl-NL', timezoneId: 'Europe/Amsterdam' });
  page = await ctx.newPage(); fouten = [];
  page.on('pageerror', e => fouten.push(e.message));
  await page.goto(base);
});
afterEach(async () => { await ctx.close(); assert.deepEqual(fouten, [], 'fouten in de pagina'); });

const scan = async velden => {
  for (const [id, v] of Object.entries(velden)) await page.fill('#' + id, v);
  await page.click('#make-searches');
};
const labels = () => page.$$eval('.q a', as => as.map(a => a.lastChild.textContent));
const opslag = () => page.evaluate(() => JSON.stringify({ ...localStorage }));
const JAN = { 's-first': 'Jan', 's-last': 'van der Berg', 's-email': 'jan.berg@voorbeeld.nl', 's-phone': '0612345678', 's-user': 'jantje88', 's-city': 'Venlo' };

test('naam, e-mail, telefoon en gebruikersnaam komen niet in de opslag', async () => {
  await scan(JAN);
  await page.$$eval('details.group', ds => ds.forEach(d => { d.open = true; }));
  const n = await page.locator('.q').count();
  for (let i = 0; i < n; i++) await page.evaluate(i => document.querySelectorAll('.q')[i].querySelector('.b-none').click(), i);
  assert.equal(await page.textContent('#scan-done'), String(n));
  const s = decodeURIComponent((await opslag()).toLowerCase());
  for (const w of ['berg', 'voorbeeld.nl', '12345678', 'jantje88', 'venlo', 'http']) assert.ok(!s.includes(w), `"${w}" staat in de opslag`);
});

test('status blijft bewaard na herladen, met dezelfde gegevens', async () => {
  await scan(JAN);
  await page.locator('.q .b-found').first().click();
  await page.fill('.foundbox input', 'oozo.nl');
  await page.reload();
  await scan(JAN);
  assert.equal(await page.textContent('#scan-found'), '1');
  assert.equal(await page.inputValue('.foundbox input'), 'oozo.nl');
});

test('oude opslag met zoeklinks wordt omgezet zonder de status kwijt te raken', async () => {
  const url = 'https://www.google.com/search?q=' + encodeURIComponent('"Jan van der Berg"');
  await page.evaluate(u => localStorage.setItem('vergeetmij-scan', JSON.stringify({ [u]: { status: 'none', opened: true } })), url);
  await page.reload();
  assert.ok(!(await opslag()).includes('Berg'), 'oude link staat nog in de opslag');
  await scan(JAN);
  assert.equal(await page.textContent('#scan-done'), '1');
});

test('een geopende groep blijft open na Niets of Gevonden', async () => {
  await scan(JAN);
  const groep = page.locator('details.group').nth(2);
  await groep.locator('summary').click();
  await groep.locator('.b-none').first().click();
  assert.equal(await page.locator('#scan-groups details.group').nth(2).evaluate(d => d.open), true);
});

test('alleen een achternaam geeft ook zoekopdrachten', async () => {
  await scan({ 's-last': 'van der Berg' });
  assert.ok((await labels()).includes('"van der Berg"'));
});

test('alleen een voornaam met woonplaats geeft geen lege zoekopdracht', async () => {
  await scan({ 's-first': 'Jan', 's-city': 'Venlo' });
  assert.deepEqual((await labels()).filter(l => /^\s| {2}|""/.test(l)), []);
});

test('meisjesnaam wordt met de voornaam gezocht', async () => {
  await scan({ 's-first': 'Anna', 's-last': 'de Vries', 's-alt': 'Jansen' });
  assert.ok((await labels()).includes('"Anna Jansen"'));
});

test('telefoonnummer als +31 (0)6 wordt goed omgezet', async () => {
  await scan({ 's-phone': '+31 (0)6 12345678' });
  const l = await labels();
  assert.ok(l.includes('"0612345678"') && l.includes('"+31612345678"'));
});

test('waarschuwing verdwijnt zodra de scan lukt', async () => {
  await page.click('#make-searches');
  assert.match(await page.textContent('#scan-msg'), /Vul minimaal/);
  await scan({ 's-first': 'Jan', 's-last': 'Berg' });
  assert.equal(await page.locator('#scan-msg').isVisible(), false);
});

const volgRij = async (sent, nu) => {
  await page.clock.setFixedTime(new Date(nu));
  await page.evaluate(s => localStorage.setItem('vergeetmij-verzoeken', JSON.stringify([{ company: 'Test', type: 'access', sent: s, status: 'Wacht op antwoord' }])), sent);
  await page.reload();
  return page.locator('#tracker td').nth(3).textContent();
};
test('termijn: 31 januari plus een maand is eind februari', async () => {
  assert.equal(await volgRij('2028-01-31T12:00:00+01:00', '2028-02-01T12:00:00+01:00'), '29-2-2028');
});
test('termijn: op de laatste dag nog niet verlopen, de dag erna wel', async () => {
  assert.equal(await volgRij('2027-03-09T09:00:00+01:00', '2027-04-09T20:00:00+02:00'), '9-4-2027');
  assert.equal(await volgRij('2027-03-09T09:00:00+01:00', '2027-04-10T08:00:00+02:00'), '9-4-2027 (verlopen)');
});

test('beschadigd overzicht: verzoek toevoegen werkt nog', async () => {
  await page.evaluate(() => localStorage.setItem('vergeetmij-verzoeken', '{"kapot":true}'));
  await page.reload();
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Voorbeeld'); await page.click('#make-letter'); await page.click('#track-letter');
  assert.equal(await page.locator('#tracker tr').count(), 1);
  assert.equal(await page.locator('#tracker td').first().textContent(), 'Voorbeeld');
});

test('opslag vol of geblokkeerd: overzicht werkt tot je de pagina sluit, met melding', async () => {
  await page.addInitScript(() => { Storage.prototype.setItem = () => { throw new Error('vol'); }; });
  await page.reload();
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Voorbeeld'); await page.click('#make-letter'); await page.click('#track-letter');
  assert.equal(await page.locator('#tracker td').first().textContent(), 'Voorbeeld');
  assert.match(await page.textContent('#storage-note'), /Opslaan lukt niet/);
});

test('mail: aangepast onderwerp gaat mee en regeleinden zijn CRLF', async () => {
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Voorbeeld'); await page.fill('#r-to', 'privacy@voorbeeld.nl'); await page.click('#make-letter');
  await page.fill('#letter', 'Onderwerp: Mijn eigen onderwerp\n\nRegel 1\nRegel 2');
  assert.equal(await page.getAttribute('#mail-letter', 'href'),
    'mailto:privacy@voorbeeld.nl?subject=Mijn%20eigen%20onderwerp&body=Regel%201%0D%0ARegel%202');
});

test('stap 4 waarschuwt als er nog haakjes in de brief staan', async () => {
  await page.click('[data-step=brief]');
  await page.click('#make-letter');
  assert.match(await page.textContent('#r-msg'), /haakjes/);
  await page.fill('#r-company', 'Voorbeeld'); await page.fill('#r-name', 'Jan'); await page.fill('#r-email', 'jan@voorbeeld.nl');
  await page.click('#make-letter');
  assert.equal(await page.locator('#r-msg').isVisible(), false);
});

test('stap 2: brieven voor aangevinkte bedrijven, verstuurd komt in het overzicht', async () => {
  await page.click('[data-step=bedrijven]');
  await page.fill('#b-filter', 'coolblue'); await page.check('.bq input');
  await page.fill('#b-name', 'Jan'); await page.fill('#b-email', 'jan@voorbeeld.nl');
  await page.click('#b-make');
  assert.match(await page.inputValue('#b-letter-0'), /verzoek ik Coolblue/);
  await page.getByRole('button', { name: 'Verstuurd, zet in overzicht' }).click();
  assert.equal(await page.locator('#tracker td').first().textContent(), 'Coolblue');
});

test('wissen haalt alles uit de opslag', async () => {
  await scan(JAN); await page.locator('.q .b-none').first().click();
  await page.click('#wipe-all'); await page.click('#wipe-all');
  assert.equal(await opslag(), '{}');
});

test('telefoon: geen enkele stap loopt buiten beeld', async () => {
  await page.evaluate(() => localStorage.setItem('vergeetmij-verzoeken', JSON.stringify([{ company: 'Nationale-Nederlanden', type: 'both', sent: '2026-11-01T10:00:00Z', status: 'Wacht op antwoord' }])));
  await page.setViewportSize({ width: 375, height: 740 });
  await page.reload();
  for (const stap of ['scan', 'bedrijven', 'lek', 'brief', 'volg']) {
    await page.click(`[data-step=${stap}]`);
    const breedte = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(breedte <= 375, `stap ${stap} is ${breedte} breed`);
  }
});

test('lange brief: maillink blijft kort genoeg voor Windows en de brief gaat naar het klembord', async () => {
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Voorbeeld'); await page.fill('#r-name', 'Jan'); await page.fill('#r-email', 'jan@voorbeeld.nl'); await page.fill('#r-to', 'privacy@voorbeeld.nl');
  await page.selectOption('#r-type', 'both'); await page.click('#make-letter');
  assert.equal(await page.locator('#mail-note').isVisible(), false);
  const brief = await page.inputValue('#letter');
  assert.match(await page.getAttribute('#mail-letter', 'href'), /artikel/);
  await page.fill('#letter', brief + '\n' + 'Extra uitleg met spaties. '.repeat(20));
  const href = await page.getAttribute('#mail-letter', 'href');
  assert.ok(href.length <= 2000, `maillink is ${href.length} tekens`);
  assert.match(decodeURIComponent(href), /^mailto:privacy@voorbeeld\.nl\?subject=Verzoek om inzage.*Plak hier je brief/);
  await page.evaluate(() => document.getElementById('mail-letter').addEventListener('click', e => e.preventDefault()));
  await page.click('#mail-letter');
  await page.waitForFunction(() => /is gekopieerd/.test(document.getElementById('mail-note').textContent));
  const klembord = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  assert.ok(klembord.startsWith('Geachte') && klembord.includes('Extra uitleg') && klembord.includes('artikel 12 lid 3'));
  await page.fill('#letter', brief);
  assert.equal(await page.locator('#mail-note').isVisible(), false);
});

test('lange brief in stap 2 krijgt dezelfde uitleg', async () => {
  await page.click('[data-step=bedrijven]');
  await page.fill('#b-filter', 'coolblue'); await page.check('.bq input'); await page.click('#b-make');
  await page.fill('#b-letter-0', 'Onderwerp: Test\n\n' + 'x '.repeat(1500));
  const mail = page.locator('.letter-card a.btn');
  assert.ok((await mail.getAttribute('href')).length <= 2000);
  assert.equal(await page.locator('.letter-card p[role=status]').isVisible(), true);
});

test('bedrijf met een nieuwe website houdt zijn vinkje', async () => {
  await page.evaluate(() => localStorage.setItem('vergeetmij-bedrijven', JSON.stringify({ selected: ['budgetenergie.nl', 'deltafiber.nl', 'kpn.com'], custom: [] })));
  await page.reload();
  await page.click('[data-step=bedrijven]');
  assert.equal(await page.textContent('#b-count'), '3');
  await page.fill('#b-filter', 'Budget Energie');
  assert.equal(await page.locator('.bq input').isChecked(), true);
});

test('bedrijvenlijst: elke website staat er een keer in, en de personenzoekers zijn gelijk aan stap 1', async () => {
  const items = await page.evaluate(() => window.VERGEETMIJ_BEDRIJVEN.flatMap(g => g.items.map(([, d]) => d)));
  assert.equal(new Set(items).size, items.length);
  await scan({ 's-last': 'Berg' });
  const zoekers = await page.evaluate(() => window.VERGEETMIJ_BEDRIJVEN.at(-1).items.map(([, d]) => d));
  const l = await labels();
  for (const z of zoekers) assert.ok(l.includes(`"Berg" op ${z}`), `${z} ontbreekt in stap 1`);
});

const coolblue = async () => {
  await page.click('[data-step=bedrijven]');
  await page.fill('#b-filter', 'coolblue'); await page.check('.bq input');
};
test('brieven opnieuw maken: wat al verstuurd is blijft verstuurd en je eigen tekst blijft staan', async () => {
  await coolblue();
  await page.fill('#b-name', 'Jan'); await page.fill('#b-email', 'jan@voorbeeld.nl'); await page.click('#b-make');
  await page.getByRole('button', { name: 'Verstuurd, zet in overzicht' }).click();
  await page.fill('#b-filter', 'kpn'); await page.locator('.bq input').first().check(); await page.click('#b-make');
  assert.equal(await page.textContent('#b-made'), '2');
  assert.equal(await page.textContent('#b-sent'), '1');
  const open = page.locator('.letter-card:not(.sent)');
  await open.locator('input[type=email]').fill('privacy@kpn.com');
  await open.locator('textarea').fill('Onderwerp: Eigen tekst\n\nHallo');
  await page.click('#b-make');
  assert.equal(await open.locator('input[type=email]').inputValue(), 'privacy@kpn.com');
  assert.match(await open.locator('textarea').inputValue(), /Eigen tekst/);
  await page.fill('#b-name', 'Jan Berg'); await page.click('#b-make');
  assert.match(await open.locator('textarea').inputValue(), /Naam: Jan Berg/);
  assert.equal(await page.textContent('#b-sent'), '1');
});

test('na herladen: bij een bedrijf dat al een verzoek kreeg staat de datum', async () => {
  await page.evaluate(() => localStorage.setItem('vergeetmij-verzoeken', JSON.stringify([{ company: 'Coolblue', type: 'access', sent: '2026-12-01T10:00:00Z', status: 'Wacht op antwoord' }])));
  await page.reload();
  await coolblue(); await page.click('#b-make');
  assert.match(await page.locator('.letter-card summary').textContent(), /Al verstuurd op 1-12-2026/);
  await page.selectOption('#b-type', 'delete'); await page.click('#b-make');
  assert.match(await page.locator('.letter-card summary').textContent(), /Nog versturen/);
});

test('stap 4: overzicht krijgt het bedrijf uit de brief, en een gewijzigd veld geeft een waarschuwing', async () => {
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Bedrijf A'); await page.fill('#r-name', 'Jan'); await page.fill('#r-email', 'jan@voorbeeld.nl');
  await page.click('#make-letter');
  await page.fill('#r-company', 'Bedrijf B');
  assert.match(await page.textContent('#r-msg'), /nog de oude/);
  await page.click('#track-letter');
  assert.equal(await page.locator('#tracker td').first().textContent(), 'Bedrijf A');
});

test('verwijderverzoek vanuit de scan: brief en mailadres van het vorige bedrijf zijn weg', async () => {
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Bedrijf A'); await page.fill('#r-to', 'privacy@a.nl'); await page.click('#make-letter');
  await page.click('[data-step=scan]'); await scan(JAN);
  await page.locator('.q .b-found').first().click(); await page.fill('.foundbox input', 'oozo.nl');
  await page.click('.foundbox .btn');
  assert.equal(await page.inputValue('#r-company'), 'oozo.nl');
  assert.equal(await page.inputValue('#r-to'), '');
  assert.equal(await page.locator('#letter-box').isVisible(), false);
});

test('Open volgende: markeren kan meteen in de balk, en aan het eind staat er een zichtbare melding', async () => {
  await page.evaluate(() => { window.open = () => null; });
  await scan({ 's-user': 'jantje88' });
  await page.click('#open-next');
  assert.match(await page.textContent('#scan-now-label'), /Instagram: jantje88/);
  await page.click('#now-none');
  assert.equal(await page.textContent('#scan-done'), '1');
  assert.equal(await page.locator('#scan-now').isVisible(), false);
  await page.click('#open-next'); await page.click('#now-found');
  assert.equal(await page.evaluate(() => document.activeElement.parentElement.className), 'foundbox');
  const n = Number(await page.textContent('#scan-count'));
  for (let i = 2; i <= n; i++) await page.click('#open-next');
  assert.match(await page.textContent('#scan-note'), new RegExp(`Bij ${n - 2} moet je nog`));
  assert.equal(await page.locator('#scan-now').isVisible(), false);
});

test('wissen vraagt een tweede klik: scan, vinkjes en een verzoek uit het overzicht', async () => {
  await scan(JAN); await page.locator('.q .b-none').first().click();
  await page.click('#reset-scan'); assert.equal(await page.textContent('#scan-done'), '1');
  await page.click('#reset-scan'); assert.equal(await page.textContent('#scan-done'), '0');
  await coolblue();
  await page.click('#b-clear'); assert.equal(await page.textContent('#b-count'), '1');
  await page.click('#b-clear'); assert.equal(await page.textContent('#b-count'), '0');
  assert.equal(await page.textContent('#b-clear'), 'Vinkjes weghalen');
  await page.click('[data-step=brief]'); await page.fill('#r-company', 'X'); await page.click('#make-letter'); await page.click('#track-letter');
  const wis = page.locator('#tracker button');
  await wis.click(); assert.equal(await wis.count(), 1);
  await wis.click(); assert.equal(await wis.count(), 0);
});

test('ander tabblad heeft een verzoek gewist: status wijzigen raakt niet het verkeerde bedrijf', async () => {
  const rij = (company, dag) => ({ company, type: 'access', sent: `2026-12-0${dag}T10:00:00Z`, status: 'Wacht op antwoord' });
  await page.evaluate(l => localStorage.setItem('vergeetmij-verzoeken', JSON.stringify(l)), [rij('A', 1), rij('B', 2), rij('C', 3)]);
  await page.reload(); await page.click('[data-step=volg]');
  await page.evaluate(l => localStorage.setItem('vergeetmij-verzoeken', JSON.stringify(l)), [rij('B', 2), rij('C', 3)]);
  await page.locator('#tracker select').nth(1).selectOption('Afgerond');
  const l = await page.evaluate(() => JSON.parse(localStorage.getItem('vergeetmij-verzoeken')));
  assert.deepEqual(l.map(r => r.company + ' ' + r.status), ['B Afgerond', 'C Wacht op antwoord']);
});

test('alles wissen zet ook Verberg uit', async () => {
  await scan(JAN); await page.check('#hide-done');
  await page.click('#wipe-all'); await page.click('#wipe-all');
  await scan(JAN); await page.locator('.q .b-none').first().click();
  assert.equal(await page.locator('.q').first().isVisible(), true);
});

test('kopiëren mislukt: de knop zegt niet dat het gelukt is', async () => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: () => Promise.reject(new Error('nee')) } });
    document.execCommand = () => false;
  });
  await page.click('[data-step=brief]'); await page.click('#make-letter'); await page.click('#copy-letter');
  await page.waitForFunction(() => document.getElementById('copy-letter').textContent !== 'Kopieer');
  assert.match(await page.textContent('#copy-letter'), /Lukt niet/);
});

test('termijn: eindigt hij in het weekend, dan telt de maandag erna', async () => {
  assert.equal(await volgRij('2027-03-10T09:00:00+01:00', '2027-04-12T20:00:00+02:00'), '12-4-2027'); // zaterdag
  assert.equal(await volgRij('2027-03-11T09:00:00+01:00', '2027-04-13T08:00:00+02:00'), '12-4-2027 (verlopen)'); // zondag
});

test('termijn: verlengd door het bedrijf geeft drie maanden, en verloopt daarna wel', async () => {
  await volgRij('2027-03-09T09:00:00+01:00', '2027-04-20T12:00:00+02:00');
  await page.click('[data-step=volg]');
  await page.locator('#tracker select').selectOption('Verlengd door bedrijf');
  assert.equal(await page.locator('#tracker td').nth(3).textContent(), '9-6-2027');
  await page.clock.setFixedTime(new Date('2027-06-10T08:00:00+02:00'));
  await page.reload();
  assert.equal(await page.locator('#tracker select').inputValue(), 'Verlengd door bedrijf');
  assert.equal(await page.locator('#tracker td').nth(3).textContent(), '9-6-2027 (verlopen)');
});

const zoekt = () => page.$$eval('.q a', as => as.map(a => a.querySelector('.eng').textContent + ' ' + (new URL(a.href).searchParams.get('q') || '')));
test('telefoon: Bing, DuckDuckGo en personenzoekers zoeken op het gewone nummer, hoe je het ook invult', async () => {
  for (const nr of ['0612345678', '06-12345678', '+31 6 12345678']) {
    await scan({ 's-phone': nr });
    const q = await zoekt();
    assert.ok(q.includes('Bing "0612345678" OR "+31612345678"'), nr + ': ' + q.join(' | '));
    assert.ok(q.includes('DuckDuckGo "0612345678"'), nr);
    assert.ok(q.some(x => x.startsWith('Google "0612345678" (site:')), nr);
  }
});

test('buitenlands nummer of tekst zonder nummer zoekt nooit op "undefined"', async () => {
  await scan({ 's-phone': '+49 151 12345678, geen' });
  const q = await zoekt();
  assert.ok(q.includes('Bing "+4915112345678"'));
  assert.ok(!q.some(x => /undefined|geen/.test(x)), q.join(' | '));
  assert.match(await page.textContent('#scan-msg'), /overgeslagen: geen/);
});

test('meisjesnaam met tussenvoegsel wordt met de voornaam gezocht, een volledige naam blijft heel', async () => {
  await scan({ 's-first': 'Anna', 's-last': 'Berg', 's-alt': 'van Dijk, Annie Bakker' });
  const l = await labels();
  assert.ok(l.includes('"Anna van Dijk"') && l.includes('"Annie Bakker"'));
  assert.ok(!l.includes('"van Dijk"') && !l.includes('"Anna Annie Bakker"'));
});

test('Enter in een veld start de scan', async () => {
  await page.fill('#s-last', 'Berg'); await page.press('#s-last', 'Enter');
  assert.equal(await page.locator('#scan').isVisible(), true);
});

test('stap 4: hetzelfde verzoek komt niet dubbel in het overzicht, en een oud verzoek geeft een waarschuwing', async () => {
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Bedrijf A'); await page.fill('#r-name', 'Jan'); await page.fill('#r-email', 'jan@voorbeeld.nl');
  await page.click('#make-letter'); await page.click('#track-letter');
  await page.click('[data-step=brief]');
  assert.equal(await page.locator('#track-letter').isDisabled(), true);
  await page.click('#make-letter');
  assert.match(await page.textContent('#r-msg'), /Bedrijf A kreeg al/);
  assert.equal(await page.locator('#track-letter').isDisabled(), false);
  await page.selectOption('#r-type', 'access'); await page.click('#make-letter');
  assert.equal(await page.locator('#r-msg').isVisible(), false);
});

test('termijn: eindigt hij op een feestdag, dan telt de eerste werkdag erna', async () => {
  const nu = '2026-12-01T12:00:00+01:00';
  const gevallen = {
    '2026-12-01': '4-1-2027',  // Nieuwjaarsdag op vrijdag, daarna weekend
    '2026-11-25': '28-12-2026', // eerste kerstdag op vrijdag, tweede op zaterdag
    '2027-02-26': '30-3-2027', // Goede Vrijdag 26 maart, tot en met tweede paasdag
    '2027-03-27': '28-4-2027', // Koningsdag
    '2027-04-05': '7-5-2027',  // Bevrijdingsdag op woensdag, daarna Hemelvaart
    '2027-04-17': '18-5-2027', // tweede pinksterdag
    '2027-01-06': '8-2-2027'   // gewoon weekend
  };
  for (const [dag, uiterlijk] of Object.entries(gevallen)) assert.equal(await volgRij(dag + 'T12:00:00+01:00', nu), uiterlijk, dag);
  assert.equal(await volgRij('2026-12-01T12:00:00+01:00', '2027-01-04T20:00:00+01:00'), '4-1-2027');
  assert.equal(await volgRij('2026-12-01T12:00:00+01:00', '2027-01-05T08:00:00+01:00'), '4-1-2027 (verlopen)');
});

test('stap 5 is bijgewerkt als de pagina open bleef staan of een ander tabblad iets toevoegde', async () => {
  await volgRij('2027-03-09T09:00:00+01:00', '2027-04-09T20:00:00+02:00');
  await page.clock.setFixedTime(new Date('2027-04-10T08:00:00+02:00'));
  await page.click('[data-step=volg]');
  assert.equal(await page.locator('#tracker td').nth(3).textContent(), '9-4-2027 (verlopen)');
  const ander = await ctx.newPage();
  await ander.goto(base);
  await ander.click('[data-step=brief]'); await ander.fill('#r-company', 'Nieuw');
  await ander.click('#make-letter'); await ander.click('#track-letter');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  assert.equal(await page.locator('#tracker tr').count(), 2);
});

test('alles wissen: je brief blijft niet achter in de mailknop', async () => {
  await page.click('[data-step=brief]');
  await page.fill('#r-company', 'Voorbeeld'); await page.fill('#r-name', 'Piet Testnaam'); await page.fill('#r-email', 'jan@voorbeeld.nl');
  await page.click('#make-letter');
  assert.ok((await page.content()).includes('Testnaam'));
  await page.click('#wipe-all'); await page.click('#wipe-all');
  assert.ok(!(await page.content()).includes('Testnaam'));
});

test('wacht het bedrijf op bewijs, dan staat de termijn stil en komen die dagen erbij', async () => {
  const kies = s => page.locator('#tracker select').selectOption(s);
  const uiterlijk = () => page.locator('#tracker td').nth(3).textContent();
  const klok = d => page.clock.setFixedTime(new Date(d));
  const STIL = 'Bedrijf wacht op mij', WACHT = 'Wacht op antwoord';
  await volgRij('2027-03-01T12:00:00+01:00', '2027-03-10T22:00:00+01:00');
  await page.click('[data-step=volg]');
  await kies(STIL);
  assert.equal(await uiterlijk(), 'Staat stil');
  await klok('2027-05-20T08:00:00+02:00'); await page.click('[data-step=volg]');
  assert.equal(await uiterlijk(), 'Staat stil'); // ook na de gewone termijn niet verlopen
  await klok('2027-03-30T08:00:00+02:00'); // 20 dagen, over de zomertijd heen
  await kies(WACHT);
  assert.equal(await uiterlijk(), '21-4-2027');
  await kies(STIL); await kies(WACHT); // verkeerde klik verandert niets
  assert.equal(await uiterlijk(), '21-4-2027');
  await klok('2027-04-22T08:00:00+02:00'); await page.reload(); await page.click('[data-step=volg]');
  assert.equal(await uiterlijk(), '21-4-2027 (verlopen)');
  await kies(STIL); // pas na de termijn om bewijs vragen maakt het niet goed
  assert.equal(await uiterlijk(), '21-4-2027 (verlopen)');
  await klok('2027-05-22T08:00:00+02:00'); await kies(WACHT);
  assert.equal(await uiterlijk(), '21-4-2027 (verlopen)');
});

test('stilgezet tijdens een verlenging: de termijn van drie maanden blijft gelden', async () => {
  await volgRij('2027-03-01T12:00:00+01:00', '2027-03-20T12:00:00+01:00');
  await page.click('[data-step=volg]');
  await page.locator('#tracker select').selectOption('Verlengd door bedrijf');
  await page.locator('#tracker select').selectOption('Bedrijf wacht op mij');
  assert.equal(await page.locator('#tracker td').nth(3).textContent(), 'Staat stil');
  await page.clock.setFixedTime(new Date('2027-03-30T12:00:00+02:00'));
  await page.locator('#tracker select').selectOption('Verlengd door bedrijf');
  assert.equal(await page.locator('#tracker td').nth(3).textContent(), '11-6-2027');
});

test('de scan zoekt niet meer op bedrijvengidsen die niet meer bestaan', async () => {
  await scan({ 's-first': 'Jan', 's-last': 'Berg' });
  const l = await labels();
  assert.ok(l.some(x => x.includes('nederlandinbedrijf.nl')));
  assert.ok(!l.some(x => /opencompanies|bedrijvenbase/.test(x)));
});
