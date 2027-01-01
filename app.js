'use strict';
// Clickjacking-bescherming: weiger te draaien in een frame van een andere site
if (window.top !== window.self) { document.documentElement.hidden = true; try { window.top.location = window.self.location; } catch (e) {} }
(function(){
  // ---------- Navigatie ----------
  const buttons = document.querySelectorAll('nav.steps button');
  function show(n){
    buttons.forEach(b => {
      b.classList.toggle('active', b.dataset.step === n);
      if (b.dataset.step === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    document.querySelectorAll('section.step').forEach(s => s.classList.toggle('active', s.id === 'step-' + n));
  }
  buttons.forEach(b => b.addEventListener('click', () => show(b.dataset.step)));

  const $ = id => document.getElementById(id);
  const val = id => $(id).value.trim();

  // ---------- Opslag in deze browser ----------
  // Lukt opslaan niet (geblokkeerd of vol), dan werkt alles door vanuit het geheugen tot de pagina sluit.
  const mem = {};
  function readStore(key) {
    if (key in mem) return mem[key];
    try { return JSON.parse(localStorage.getItem(key)); }
    catch (e) { if (!(e instanceof SyntaxError)) storageWarning(); return null; }
  }
  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); delete mem[key]; }
    catch (e) { mem[key] = value; storageWarning(); }
  }
  function clearStore(keys) {
    keys.forEach(k => { delete mem[k]; try { localStorage.removeItem(k); } catch (e) {} });
  }
  function storageWarning() { $('storage-note').textContent = 'Opslaan lukt niet in deze browser; je overzicht verdwijnt als je de pagina sluit.'; }

  // Wissen kan niet terug, dus vraagt de knop eerst om een tweede klik
  function twoClicks(btn, action) {
    const text = btn.textContent;
    let timer = 0;
    const reset = () => { clearTimeout(timer); timer = 0; btn.textContent = text; };
    btn.addEventListener('click', () => {
      if (timer) { reset(); action(); return; }
      btn.textContent = 'Zeker weten? Klik nogmaals';
      timer = setTimeout(reset, 4000);
    });
  }
  // Kopiëren, en eerlijk zeggen als het niet lukt
  async function copyFrom(area, btn) {
    let ok = true;
    try { await navigator.clipboard.writeText(area.value); }
    catch (e) { area.select(); try { ok = document.execCommand('copy'); } catch (e2) { ok = false; } }
    btn.textContent = ok ? 'Gekopieerd ✓' : 'Lukt niet, kopieer de tekst zelf';
    setTimeout(() => { btn.textContent = 'Kopieer'; }, ok ? 2000 : 5000);
  }

  // Mailprogramma's verwachten regeleinden als CRLF (RFC 6068)
  function mailHref(to, letter, subject) {
    const m = letter.match(/^Onderwerp:[ \t]*(.*)(?:\n|$)/);
    const text = letter.replace(/^Onderwerp:.*(?:\n\n?|$)/, '').replace(/\r?\n/g, '\r\n');
    return 'mailto:' + enc(to).replace(/%40/g, '@') + '?subject=' + enc(m ? m[1] : subject) + '&body=' + enc(text);
  }
  // Windows opent een maillink van meer dan ongeveer 2000 tekens niet: klikken doet dan niets, zonder melding.
  // Is de brief te lang, dan opent de mail zonder brief en zetten we de brief op het klembord.
  const MAIL_MAX = 1900;
  const PASTE = 'Plak hier je brief (Ctrl+V, of ingedrukt houden en Plakken).';
  function setMail(link, note, to, letter, subject) {
    const full = mailHref(to, letter, subject), long = full.length > MAIL_MAX;
    const kop = (letter.match(/^Onderwerp:.*(?:\n|$)/) || [''])[0].trim();
    link.href = long ? mailHref(to, (kop ? kop + '\n\n' : '') + PASTE, subject) : full;
    note.textContent = long ? 'Deze brief is te lang om automatisch in je mail te zetten. Klik je op Open in mailprogramma, dan wordt de brief gekopieerd en plak je hem zelf in de mail.' : '';
    note.hidden = !long;
    link.onclick = !long ? null : () => {
      const text = letter.replace(/^Onderwerp:.*(?:\n\n?|$)/, '');
      const fail = () => { note.textContent = 'Kopiëren lukte niet. Klik eerst op Kopieer en plak de brief daarna in je mail.'; };
      try { navigator.clipboard.writeText(text).then(() => { note.textContent = 'Je brief is gekopieerd. Plak hem in de mail die opengaat.'; }, fail); } catch (e) { fail(); }
    };
  }

  // ---------- Stap 1: deep scan ----------
  const list = s => s.split(',').map(x => x.trim()).filter(Boolean);
  const uniq = a => [...new Set(a)];
  const enc = encodeURIComponent;

  const ENGINES = {
    Google: q => 'https://www.google.com/search?q=' + enc(q),
    Bing: q => 'https://www.bing.com/search?q=' + enc(q),
    DuckDuckGo: q => 'https://duckduckgo.com/?q=' + enc(q)
  };

  // Naamvarianten: "Jan van der Berg", "J. van der Berg", "van der Berg, Jan", "Jan Berg".
  // Een los woord bij Andere namen kan een voornaam of een meisjesnaam zijn, dus allebei proberen.
  // Zo ook een meisjesnaam met tussenvoegsel ("van Dijk"): dat is geen volledige naam.
  const TUSSEN = /^(van|von|de|den|der|het|ter|ten|te|op|in|aan|bij|uit|['’][ts])\s/i;
  function nameVariants(first, last, alts) {
    const isFull = a => a.includes(' ') && !TUSSEN.test(a);
    const surnames = alts.filter(a => !isFull(a)); // een los woord, of tussenvoegsel plus achternaam
    const v = [];
    const parts = last.split(/\s+/).filter(Boolean);
    const core = parts[parts.length - 1] || '';
    const tussen = parts.slice(0, -1).join(' ');
    const firsts = uniq([first, ...alts.filter(a => !a.includes(' '))].filter(Boolean));
    firsts.forEach(f => {
      if (last) {
        v.push(`${f} ${last}`);
        v.push(`${f[0]}. ${last}`);
        v.push(`${last}, ${f}`);
        if (tussen) v.push(`${f} ${core}`);
      } else v.push(f);
    });
    if (last && !firsts.length) v.push(last);
    if (first && last) surnames.forEach(a => v.push(`${first} ${a}`));
    alts.filter(a => isFull(a) || (!first && a.includes(' '))).forEach(a => v.push(a)); // volledige alternatieve naam
    return uniq(v);
  }

  // Telefoonvarianten: 0612345678, 06-12345678, 06 12345678, +31612345678, +31 6 12345678, 0031612345678
  const digits = p => p.replace(/[^\d+]/g, '');
  function plainPhone(p) {
    let d = digits(p);
    if (d.startsWith('+31')) d = '0' + d.slice(3);
    if (d.startsWith('0031')) d = '0' + d.slice(4);
    d = d.replace(/^00(?=[1-9]\d{8}$)/, '0'); // +31 (0)6 ...
    return d;
  }
  function phoneVariants(p) {
    const d = plainPhone(p), out = [p.trim(), d];
    if (/^0\d{9}$/.test(d)) {
      const intl = '+31' + d.slice(1);
      out.push(intl, '0031' + d.slice(1));
      if (d.startsWith('06')) {
        out.push(`06-${d.slice(2)}`, `06 ${d.slice(2)}`, `+31 6 ${d.slice(2)}`, `06 ${d.slice(2,4)} ${d.slice(4,6)} ${d.slice(6,8)} ${d.slice(8)}`);
      } else {
        out.push(`${d.slice(0,3)}-${d.slice(3)}`, `${d.slice(0,4)}-${d.slice(4)}`); // netnummer van 3 of 4 cijfers
      }
    }
    return uniq(out.filter(Boolean));
  }

  // Nederlandse sites die persoonsgegevens publiceren of verzamelen
  const NL_PEOPLE = ['locatefamily.com', 'oozo.nl', 'drimble.nl', 'gevonden.cc', 'detelefoongids.nl', 'telefoonboek.nl'];
  const NL_COMPANY = ['nederlandinbedrijf.nl', 'cylex-bedrijvengids.nl', 'cylex.nl', 'kvk.nl'];
  const SOCIAL = ['linkedin.com', 'facebook.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'youtube.com', 'reddit.com', 'pinterest.com', 'github.com', 'twitch.tv'];
  const PROFILE_URLS = {
    Instagram: u => `https://www.instagram.com/${u}/`,
    TikTok: u => `https://www.tiktok.com/@${u}`,
    X: u => `https://x.com/${u}`,
    Facebook: u => `https://www.facebook.com/${u}`,
    YouTube: u => `https://www.youtube.com/@${u}`,
    Twitch: u => `https://www.twitch.tv/${u}`,
    GitHub: u => `https://github.com/${u}`,
    Reddit: u => `https://www.reddit.com/user/${u}/`,
    Pinterest: u => `https://www.pinterest.com/${u}/`,
    Snapchat: u => `https://www.snapchat.com/add/${u}`
  };

  function buildScan(d) {
    const groups = [];
    const add = (g, label, url, eng) => g.items.push({ label, url, eng });
    const group = (title, desc) => { const g = { title, desc, items: [] }; groups.push(g); return g; };
    const names = nameVariants(d.first, d.last, d.alts);
    const main = names[0];

    if (names.length) {
      const g = group('Zoekmachines: je naam', 'Elke schrijfwijze van je naam in Google, Bing en DuckDuckGo. Andere zoekmachines tonen vaak andere resultaten.');
      names.forEach(n => Object.entries(ENGINES).forEach(([e, f]) => add(g, `"${n}"`, f(`"${n}"`), e)));

      if (d.cities.length || d.orgs.length) {
        const g2 = group('Naam + woonplaats, werk of school', 'Combinaties maken resultaten persoonlijker en vinden pagina\'s die alleen op je naam niet opvallen.');
        names.slice(0, 2).forEach(n => {
          [...d.cities, ...d.orgs].forEach(x => Object.entries(ENGINES).forEach(([e, f]) => add(g2, `"${n}" "${x}"`, f(`"${n}" "${x}"`), e)));
        });
      }

      const g3 = group('Nederlandse personenzoekers en gegevenshandelaren', 'Sites die namen, adressen en telefoonnummers publiceren. Hier staat vaak iets wat je wilt laten verwijderen.');
      names.slice(0, 2).forEach(n => NL_PEOPLE.forEach(s => add(g3, `"${n}" op ${s}`, ENGINES.Google(`"${n}" site:${s}`), 'Google')));
      if (d.last) d.cities.forEach(c => add(g3, `${d.last} in ${c} op personenzoekers`, ENGINES.Google(`"${d.last}" "${c}" (${NL_PEOPLE.map(s => 'site:' + s).join(' OR ')})`), 'Google'));

      const g4 = group('Bedrijfsregisters en bedrijvengidsen', 'Heb je ooit een eenmanszaak of bv gehad, dan kunnen je naam en adres in bedrijvengidsen staan.');
      names.slice(0, 2).forEach(n => NL_COMPANY.forEach(s => add(g4, `"${n}" op ${s}`, ENGINES.Google(`"${n}" site:${s}`), 'Google')));

      const g5 = group('Sociale media', 'Zoek per platform via Google én in de zoekfunctie van het platform zelf. Voor sommige platforms moet je ingelogd zijn.');
      SOCIAL.forEach(s => add(g5, `"${main}" op ${s}`, ENGINES.Google(`"${main}" site:${s}`), 'Google'));
      const full = `${d.first} ${d.last}`.trim() || main;
      add(g5, `LinkedIn: personen "${full}"`, 'https://www.linkedin.com/search/results/people/?keywords=' + enc(full), 'LinkedIn');
      add(g5, `Facebook: personen "${full}"`, 'https://www.facebook.com/search/people/?q=' + enc(full), 'Facebook');
      add(g5, `TikTok: accounts "${full}"`, 'https://www.tiktok.com/search/user?q=' + enc(full), 'TikTok');
      add(g5, `X: accounts "${full}"`, 'https://x.com/search?q=' + enc(full) + '&f=user', 'X');
      add(g5, `YouTube: "${full}"`, 'https://www.youtube.com/results?search_query=' + enc(`"${full}"`), 'YouTube');
      add(g5, `Reddit: "${full}"`, 'https://www.reddit.com/search/?q=' + enc(`"${full}"`), 'Reddit');

      const g6 = group('Documenten en overheid', 'Cv\'s, ledenlijsten, notulen en gemeentestukken met je naam. Vooral pdf\'s blijven vaak jaren online staan.');
      ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'csv'].forEach(t => add(g6, `"${main}" in .${t}-bestanden`, ENGINES.Google(`"${main}" filetype:${t}`), 'Google'));
      add(g6, `"${main}" op overheidssites`, ENGINES.Google(`"${main}" site:overheid.nl OR site:officielebekendmakingen.nl OR site:gemeenteraad.nl`), 'Google');
      add(g6, `"${main}" in Bing-documenten`, ENGINES.Bing(`"${main}" filetype:pdf`), 'Bing');

      const g7 = group('Afbeeldingen en nieuws', 'Foto\'s en artikelen waarin je naam voorkomt. Wil je weten waar een foto van jezelf staat, upload hem dan bij Google Lens of TinEye.');
      add(g7, `Google Afbeeldingen: "${main}"`, 'https://www.google.com/search?tbm=isch&q=' + enc(`"${main}"`), 'Google');
      add(g7, `Bing Afbeeldingen: "${main}"`, 'https://www.bing.com/images/search?q=' + enc(`"${main}"`), 'Bing');
      add(g7, `Google Nieuws: "${main}"`, 'https://www.google.com/search?tbm=nws&q=' + enc(`"${main}"`), 'Google');
      add(g7, 'Zoek met je eigen foto: Google Lens', 'https://lens.google.com/', 'Lens');
      add(g7, 'Zoek met je eigen foto: TinEye', 'https://tineye.com/', 'TinEye');
    }

    if (d.emails.length) {
      const g = group('E-mailadressen', 'Waar je e-mailadres openbaar staat: forums, ledenlijsten, documenten, oude profielen.');
      d.emails.forEach(m => {
        Object.entries(ENGINES).forEach(([e, f]) => add(g, `"${m}"`, f(`"${m}"`), e));
        add(g, `"${m}" in documenten`, ENGINES.Google(`"${m}" (filetype:pdf OR filetype:xls OR filetype:xlsx OR filetype:csv OR filetype:doc)`), 'Google');
        const local = m.split('@')[0];
        if (local && local.length > 3) add(g, `Gebruikersnaam "${local}" uit je e-mailadres`, ENGINES.Google(`"${local}"`), 'Google');
      });
      add(g, 'Datalekken: Have I Been Pwned', 'https://haveibeenpwned.com/', 'Datalek');
      add(g, 'Datalekken: Mozilla Monitor', 'https://monitor.mozilla.org/', 'Datalek');
    }

    if (d.phones.length) {
      const g = group('Telefoonnummers', 'Elk nummer in meerdere schrijfwijzen, want sites noteren nummers verschillend.');
      d.phones.forEach(p => {
        phoneVariants(p).forEach(v => add(g, `"${v}"`, ENGINES.Google(`"${v}"`), 'Google'));
        // Hier het gewone nummer (0612345678), hoe je het ook hebt ingevuld
        const nr = plainPhone(p), intl = /^0\d{9}$/.test(nr) ? ` OR "+31${nr.slice(1)}"` : '';
        add(g, `"${nr}" in Bing`, ENGINES.Bing(`"${nr}"${intl}`), 'Bing');
        add(g, `"${nr}" in DuckDuckGo`, ENGINES.DuckDuckGo(`"${nr}"`), 'DuckDuckGo');
        add(g, `${nr} op personenzoekers`, ENGINES.Google(`"${nr}" (${NL_PEOPLE.map(s => 'site:' + s).join(' OR ')})`), 'Google');
      });
    }

    if (d.users.length) {
      const g = group('Gebruikersnamen', 'Bestaat er een profiel met deze naam? Ook oude accounts die je vergeten bent. Een foutpagina betekent: niets gevonden.');
      d.users.forEach(u => {
        Object.entries(PROFILE_URLS).forEach(([p, f]) => add(g, `${p}: ${u}`, f(enc(u)), p));
        add(g, `"${u}" overal op internet`, ENGINES.Google(`"${u}"`), 'Google');
        add(g, `"${u}" in Bing`, ENGINES.Bing(`"${u}"`), 'Bing');
      });
    }

    // dubbele links eruit
    const seen = new Set();
    groups.forEach(g => g.items = g.items.filter(i => !seen.has(i.url) && seen.add(i.url)));
    return groups.filter(g => g.items.length);
  }

  // Status per zoekopdracht (alleen in deze browser).
  // Een zoeklink bevat je naam, e-mailadres of telefoonnummer. Daarom bewaren we niet de link,
  // maar een code die met een willekeurig getal per browser uit de link is berekend.
  const SKEY = 'vergeetmij-scan';
  const newSalt = () => [...crypto.getRandomValues(new Uint32Array(2))].map(n => n.toString(36)).join('');
  function codeFor(salt, text) { // cyrb53: snelle hash van 53 bits, geen versleuteling
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (const ch of salt + '|' + text) {
      const c = ch.codePointAt(0);
      h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  function loadScan() {
    const x = readStore(SKEY);
    if (isObj(x) && typeof x.salt === 'string' && isObj(x.items)) return x;
    const fresh = { salt: newSalt(), items: {} };
    // Oude opslag had de hele zoeklink als sleutel: omzetten, zodat je gegevens eruit verdwijnen
    if (isObj(x)) Object.entries(x).forEach(([url, v]) => { if (isObj(v)) fresh.items[codeFor(fresh.salt, url)] = v; });
    return fresh;
  }
  function saveScan(s) { writeStore(SKEY, s); }
  const statusOf = (s, url) => s.items[codeFor(s.salt, url)] || {};
  function changeScan(url, change) {
    const s = loadScan();
    s.items[codeFor(s.salt, url)] = { ...statusOf(s, url), ...change };
    saveScan(s);
  }
  if (readStore(SKEY)) saveScan(loadScan());

  let currentGroups = [];
  let busy = null; // de zoekopdracht die je met Open volgende hebt geopend
  function showBusy(item, msg) {
    busy = item;
    $('scan-now').hidden = !item;
    $('scan-now-label').textContent = item ? `${item.eng}: ${item.label}` : '';
    $('scan-note').textContent = msg || '';
    $('scan-note').hidden = !msg;
  }

  function renderScan(keepOpen) {
    const st = loadScan();
    const box = $('scan-groups');
    // Wat open stond blijft open; bij een nieuwe scan alleen de eerste groep
    const open = keepOpen ? new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.title)) : null;
    box.replaceChildren();
    currentGroups.forEach((g, gi) => {
      const det = document.createElement('details');
      det.className = 'group';
      det.dataset.title = g.title;
      det.open = open ? open.has(g.title) : gi === 0;
      const sum = document.createElement('summary');
      const t = document.createElement('span'); t.textContent = g.title;
      const c = document.createElement('span'); c.className = 'small';
      sum.append(t, c);
      const p = document.createElement('p'); p.className = 'gdesc'; p.textContent = g.desc;
      det.append(sum, p);
      let done = 0;
      g.items.forEach(item => {
        const s = statusOf(st, item.url);
        if (s.status) done++;
        const row = document.createElement('div');
        row.className = 'q' + (s.status ? ' ' + s.status : '');
        row.dataset.url = item.url;
        const a = document.createElement('a');
        a.href = item.url; a.target = '_blank'; a.rel = 'noopener noreferrer';
        const eng = document.createElement('span'); eng.className = 'eng'; eng.textContent = item.eng;
        a.append(eng, document.createTextNode(item.label));
        a.addEventListener('click', () => { markOpened(item.url); });
        const btns = document.createElement('div'); btns.className = 'st';
        const bn = document.createElement('button'); bn.className = 'b-none'; bn.textContent = 'Niets';
        const bf = document.createElement('button'); bf.className = 'b-found'; bf.textContent = 'Gevonden';
        bn.onclick = () => setStatus(item.url, s.status === 'none' ? null : 'none');
        bf.onclick = () => setStatus(item.url, s.status === 'found' ? null : 'found');
        btns.append(bn, bf);
        row.append(a, btns);
        if (s.status === 'found') {
          const fb = document.createElement('div'); fb.className = 'foundbox';
          const inp = document.createElement('input');
          inp.placeholder = 'Op welke website? Bijv. oozo.nl';
          inp.value = s.site || '';
          inp.oninput = () => changeScan(item.url, { site: inp.value });
          const go = document.createElement('button'); go.className = 'btn'; go.textContent = 'Maak verwijderverzoek';
          go.onclick = () => {
            // Een brief en mailadres van een vorig bedrijf mogen niet blijven staan
            current = null; $('letter-box').hidden = true; $('r-msg').hidden = true; $('r-to').value = '';
            $('r-company').value = inp.value || ''; $('r-type').value = 'delete'; show('brief'); $('r-company').focus();
          };
          fb.append(inp, go);
          row.append(fb);
        }
        det.append(row);
      });
      c.textContent = `${done} van ${g.items.length} gecontroleerd`;
      box.append(det);
    });
    updateCounts();
  }

  function allItems() { return currentGroups.flatMap(g => g.items); }
  function updateCounts() {
    const st = loadScan(), items = allItems();
    const done = items.filter(i => statusOf(st, i.url).status).length;
    const found = items.filter(i => statusOf(st, i.url).status === 'found').length;
    $('scan-count').textContent = items.length;
    $('scan-done').textContent = done;
    $('scan-found').textContent = found;
    $('scan-progress').style.width = items.length ? (done / items.length * 100) + '%' : '0';
  }
  function setStatus(url, status) {
    changeScan(url, { status });
    if (busy && busy.url === url && status) showBusy(null);
    // De lijst wordt opnieuw opgebouwd: zet de focus terug op dezelfde knop (toetsenbord)
    const btns = () => [...$('scan-groups').querySelectorAll('.st button')];
    const at = btns().indexOf(document.activeElement);
    renderScan(true);
    if (at >= 0) btns()[at].focus({ preventScroll: true });
  }
  function markOpened(url) { changeScan(url, { opened: true }); }

  $('make-searches').addEventListener('click', () => {
    const d = {
      first: val('s-first'), last: val('s-last'), alts: list(val('s-alt')),
      cities: list(val('s-city')), emails: list(val('s-email')), phones: list(val('s-phone')),
      users: list(val('s-user')).map(u => u.replace(/^@/, '')), orgs: list(val('s-org'))
    };
    // Tekst zonder echt nummer erin geeft alleen onzin-zoekopdrachten
    const wrong = d.phones.filter(p => digits(p).length < 6);
    d.phones = d.phones.filter(p => !wrong.includes(p));
    const skipped = wrong.length ? `Geen telefoonnummer, dus overgeslagen: ${wrong.join(', ')}.` : '';
    if (!d.first && !d.last && !d.emails.length && !d.phones.length && !d.users.length) {
      alertBox(`${skipped} Vul minimaal je naam, een e-mailadres, telefoonnummer of gebruikersnaam in.`.trim()); return;
    }
    alertBox(skipped);
    currentGroups = buildScan(d);
    showBusy(null);
    $('scan').hidden = false;
    renderScan();
    $('scan').scrollIntoView({ behavior: 'smooth' });
  });

  document.querySelectorAll('#step-scan .row input').forEach(el => el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing) $('make-searches').click();
  }));

  function alertBox(msg) {
    let n = $('scan-msg');
    if (!n) { n = document.createElement('div'); n.id = 'scan-msg'; n.className = 'note warn'; $('make-searches').after(n); }
    n.textContent = msg;
    n.hidden = !msg;
  }

  $('open-next').addEventListener('click', () => {
    const st = loadScan();
    const next = allItems().find(i => !(statusOf(st, i.url).status || statusOf(st, i.url).opened));
    if (!next) {
      const open = allItems().filter(i => !statusOf(st, i.url).status).length;
      showBusy(null, open ? `Alle zoekopdrachten zijn geopend. Bij ${open} moet je nog Niets of Gevonden kiezen.` : 'Klaar: je hebt alle zoekopdrachten gecontroleerd.');
      return;
    }
    window.open(next.url, '_blank', 'noopener,noreferrer');
    markOpened(next.url);
    showBusy(next);
  });
  $('now-none').addEventListener('click', () => { if (busy) setStatus(busy.url, 'none'); });
  $('now-found').addEventListener('click', () => {
    if (!busy) return;
    const url = busy.url;
    setStatus(url, 'found');
    // Naar de regel zelf, want daar vul je de website in
    const row = [...$('scan-groups').querySelectorAll('.q')].find(r => r.dataset.url === url);
    if (!row) return;
    row.closest('details').open = true;
    row.scrollIntoView({ block: 'center' });
    row.querySelector('.foundbox input').focus({ preventScroll: true });
  });
  $('hide-done').addEventListener('change', e => $('scan-groups').classList.toggle('hide-done', e.target.checked));
  twoClicks($('reset-scan'), () => { clearStore([SKEY]); showBusy(null); renderScan(true); });
  $('export-scan').addEventListener('click', () => {
    const st = loadScan();
    const lines = ['Vergeet Mij – overzicht deep scan', new Date().toLocaleString('nl-NL'), ''];
    currentGroups.forEach(g => {
      lines.push('== ' + g.title);
      g.items.forEach(i => {
        const s = statusOf(st, i.url);
        const mark = s.status === 'found' ? '[GEVONDEN' + (s.site ? ': ' + s.site : '') + ']' : s.status === 'none' ? '[niets]' : '[nog doen]';
        lines.push(`${mark} ${i.eng} – ${i.label}\n    ${i.url}`);
      });
      lines.push('');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vergeet-mij-scan.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // ---------- Stap 4: brief ----------
  function today(){ return new Date().toLocaleDateString('nl-NL', {day:'numeric', month:'long', year:'numeric'}); }

  // Eén brief maken; gebruikt door stap 2 (veel bedrijven tegelijk) en stap 4 (één bedrijf)
  function letterFor(o){
    const type = o.type, company = o.company || '[bedrijf]', name = o.name || '[jouw naam]',
          email = o.email || '[jouw e-mailadres]', extra = o.extra;
    const subject = {
      delete: 'Verzoek tot verwijdering van persoonsgegevens (art. 17 AVG)',
      access: 'Verzoek om inzage in persoonsgegevens (art. 15 AVG)',
      both: 'Verzoek om inzage en verwijdering van persoonsgegevens (art. 15 en 17 AVG)'
    }[type];

    let body = `Geachte heer/mevrouw,\n\n`;
    if (type === 'access' || type === 'both') {
      body += `Op grond van artikel 15 van de Algemene Verordening Gegevensbescherming (AVG) verzoek ik ${company} om mij te laten weten of u persoonsgegevens van mij verwerkt. Zo ja, dan ontvang ik graag:\n` +
        `- een kopie van alle persoonsgegevens die u van mij heeft;\n` +
        `- de doelen waarvoor u deze gegevens gebruikt;\n` +
        `- met wie u deze gegevens heeft gedeeld;\n` +
        `- hoe lang u deze gegevens bewaart;\n` +
        `- waar u deze gegevens vandaan heeft, als u ze niet van mij zelf heeft gekregen.\n\n`;
    }
    if (type === 'delete' || type === 'both') {
      body += (type === 'both' ? `Daarnaast verzoek ik u` : `Op grond van artikel 17 van de Algemene Verordening Gegevensbescherming (AVG) verzoek ik u`) +
        ` om alle persoonsgegevens die u van mij verwerkt te verwijderen. Heeft u mijn gegevens met anderen gedeeld, dan verzoek ik u hen op de hoogte te brengen van dit verzoek (artikel 19 AVG). Bent u wettelijk verplicht bepaalde gegevens te bewaren, laat mij dan weten om welke gegevens het gaat en op grond van welke verplichting.\n\n`;
    }
    body += `Om mij te kunnen herkennen:\n- Naam: ${name}\n- E-mailadres: ${email}\n` + (extra ? `- Overig: ${extra}\n` : '') + `\n`;
    body += `Volgens artikel 12 lid 3 AVG dient u binnen één maand na ontvangst op dit verzoek te reageren. Ik ontvang graag een bevestiging van ontvangst.\n\n` +
      `Met vriendelijke groet,\n\n${name}\n${today()}`;
    return {subject, body};
  }
  function buildLetter(){
    return letterFor({ type: $('r-type').value, company: val('r-company'), name: val('r-name'), email: val('r-email'), extra: val('r-extra') });
  }

  let current = null;
  const TRACK = $('track-letter').textContent;
  $('make-letter').addEventListener('click', () => {
    current = { ...buildLetter(), company: val('r-company'), type: $('r-type').value };
    $('letter').value = 'Onderwerp: ' + current.subject + '\n\n' + current.body;
    $('letter-box').hidden = false;
    const compleet = val('r-company') && val('r-name') && val('r-email');
    // Eerder al verstuurd? Dan niet per ongeluk nog een keer
    const before = sentBefore(current.company, current.type);
    $('r-msg').textContent = !compleet ? 'Let op: vul de naam van het bedrijf, je naam en je e-mailadres in, anders staan er nog [haakjes] in de brief.'
      : before ? `Let op: ${current.company} kreeg al zo'n verzoek op ${new Date(before.sent).toLocaleDateString('nl-NL')}. Kijk in stap 5.` : '';
    $('r-msg').hidden = !$('r-msg').textContent;
    $('track-letter').disabled = false; $('track-letter').textContent = TRACK;
    updateMailLink();
  });
  function updateMailLink(){
    setMail($('mail-letter'), $('mail-note'), val('r-to'), $('letter').value, current.subject);
  }
  $('letter').addEventListener('input', updateMailLink);
  $('r-to').addEventListener('input', () => current && updateMailLink());
  $('copy-letter').addEventListener('click', () => copyFrom($('letter'), $('copy-letter')));
  // De brief verandert niet vanzelf mee, want je kunt er zelf iets in hebben aangepast
  ['r-type', 'r-company', 'r-name', 'r-email', 'r-extra'].forEach(id => $(id).addEventListener('input', () => {
    if (!current) return;
    $('r-msg').textContent = 'Je hebt iets gewijzigd. De brief hieronder is nog de oude. Klik op Maak brief voor een nieuwe.';
    $('r-msg').hidden = false;
  }));

  // ---------- Stap 5: tracker ----------
  const KEY = 'vergeetmij-verzoeken';
  function load(){ const l = readStore(KEY); return Array.isArray(l) ? l.filter(isObj) : []; }
  function save(list){ writeStore(KEY, list); }
  function sentBefore(company, type) {
    const same = r => String(r.company).toLowerCase() === company.toLowerCase() && r.type === type && !isNaN(new Date(r.sent));
    return company ? load().filter(same).pop() : undefined;
  }
  const typeLabel = {delete:'Verwijderen', access:'Inzage', both:'Inzage + verwijderen'};

  // Een maand later (of drie bij een verlenging), uiterlijk aan het eind van die dag. Bestaat de dag niet (31 januari),
  // dan de laatste dag van de maand. Valt die in het weekend of op een feestdag, dan telt de eerste werkdag erna
  // (EDPB-richtsnoeren 01/2022, punt 161, en Verordening 1182/71, artikel 3 lid 4).
  // Stond de termijn stil, dan komen die dagen erbij (punt 159).
  function dueDate(sent, months, extra) {
    const last = new Date(sent.getFullYear(), sent.getMonth() + months + 1, 0).getDate();
    const due = new Date(sent.getFullYear(), sent.getMonth() + months, Math.min(sent.getDate(), last) + (extra || 0), 23, 59, 59);
    while (!isWorkday(due)) due.setDate(due.getDate() + 1);
    return due;
  }
  // Nederlandse feestdagen uit artikel 3 van de Algemene termijnenwet. Eerste paasdag en eerste pinksterdag zijn altijd zondag.
  const FIXED = ['1-1', '27-4', '5-5', '25-12', '26-12']; // is Koningsdag op zaterdag 26 april, dan is dat al weekend
  const EASTER = [-2, 1, 39, 50]; // Goede Vrijdag, tweede paasdag, Hemelvaart, tweede pinksterdag: dagen vanaf Pasen
  function easter(y) { // methode van Meeus/Jones/Butcher
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
    const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
    const l = (32 + 2 * e + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    const n = h + l - 7 * m + 114;
    return new Date(y, Math.floor(n / 31) - 1, n % 31 + 1);
  }
  function isWorkday(d) {
    if (d.getDay() === 0 || d.getDay() === 6 || FIXED.includes(`${d.getDate()}-${d.getMonth() + 1}`)) return false;
    return !EASTER.some(days => {
      const f = easter(d.getFullYear()); f.setDate(f.getDate() + days);
      return f.getMonth() === d.getMonth() && f.getDate() === d.getDate();
    });
  }

  const EXTENDED = 'Verlengd door bedrijf';
  const PAUSED = 'Bedrijf wacht op mij';
  const STATUSES = ['Wacht op antwoord', EXTENDED, PAUSED, 'Afgerond', 'Geweigerd', 'Klacht ingediend'];
  // Hele dagen, los van het uur en van zomertijd
  const daysBetween = (a, b) => Math.max(0, Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 864e5));
  const isPaused = r => r.status === PAUSED && !isNaN(new Date(r.paused || ''));
  const dueOf = r => dueDate(new Date(r.sent), r.status === EXTENDED || (r.status === PAUSED && r.months === 3) ? 3 : 1,
    Number.isInteger(r.pausedDays) && r.pausedDays > 0 ? Math.min(r.pausedDays, 3650) : 0);
  function setTracked(r, status) {
    const now = new Date();
    if (isPaused(r)) r.pausedDays = (Number.isInteger(r.pausedDays) ? r.pausedDays : 0) + daysBetween(new Date(r.paused), now);
    delete r.paused;
    if (status === PAUSED) {
      // Vraagt een bedrijf pas na de termijn om bewijs, dan blijft het te laat
      if (now <= dueOf(r)) r.paused = now.toISOString();
      r.months = r.status === EXTENDED ? 3 : 1;
    } else delete r.months;
    r.status = status;
  }
  const cell = (tr, text, cls) => { const td = document.createElement('td'); td.textContent = text; if (cls) td.className = cls; tr.appendChild(td); return td; };

  function render(){
    const items = load(), tb = $('tracker');
    tb.replaceChildren();
    if (!items.length){
      const tr = document.createElement('tr'); const td = cell(tr, 'Nog geen verzoeken. Maak ze in stap 2 of 4.', 'small'); td.colSpan = 6; tb.appendChild(tr); return;
    }
    const now = new Date();
    items.forEach((r, i) => {
      const sent = new Date(r.sent);
      if (isNaN(sent)) return; // beschadigde invoer overslaan
      const status = STATUSES.includes(r.status) ? r.status : STATUSES[0];
      const due = dueOf({ ...r, status }), paused = isPaused(r);
      const late = (status === STATUSES[0] || status === EXTENDED || status === PAUSED) && !paused && now > due;
      const tr = document.createElement('tr');
      cell(tr, String(r.company || 'Onbekend bedrijf').slice(0, 200));
      cell(tr, typeLabel[r.type] || 'Onbekend');
      cell(tr, sent.toLocaleDateString('nl-NL'));
      cell(tr, paused ? 'Staat stil' : due.toLocaleDateString('nl-NL') + (late ? ' (verlopen)' : ''), late ? 'late' : '');
      const sel = document.createElement('select');
      STATUSES.forEach(s => { const o = document.createElement('option'); o.textContent = s; sel.appendChild(o); });
      sel.value = status;
      // Regel opnieuw opzoeken: een ander tabblad kan het overzicht intussen hebben veranderd
      const change = fn => {
        const l = load(), same = x => !!x && x.sent === r.sent && x.company === r.company && x.type === r.type;
        const at = same(l[i]) ? i : l.findIndex(same);
        if (at >= 0) { fn(l, at); save(l); }
        render();
      };
      sel.addEventListener('change', () => change((l, at) => { setTracked(l[at], sel.value); }));
      const tdSel = document.createElement('td'); tdSel.appendChild(sel); tr.appendChild(tdSel);
      const del = document.createElement('button'); del.className = 'btn secondary nomargin'; del.textContent = 'Wis';
      twoClicks(del, () => change((l, at) => l.splice(at, 1)));
      const tdDel = document.createElement('td'); tdDel.appendChild(del); tr.appendChild(tdDel);
      // Kolomnaam per cel, voor de weergave op een telefoon
      ['Bedrijf', 'Soort', 'Verstuurd', 'Uiterlijk antwoord', 'Status'].forEach((n, k) => { tr.children[k].dataset.label = n; });
      sel.setAttribute('aria-label', 'Status');
      tb.appendChild(tr);
    });
  }

  // ---------- Stap 2: bekende bedrijven ----------
  // Bewaard in deze browser: alleen welke bedrijven zijn aangevinkt en zelf toegevoegde bedrijfsnamen.
  // Naam, e-mailadres en de brieven zelf worden niet bewaard.
  const BKEY = 'vergeetmij-bedrijven';
  const strs = (a, max, len) => Array.isArray(a) ? a.filter(s => typeof s === 'string').map(s => s.slice(0, len)).slice(0, max) : [];
  // Bedrijven die een andere website kregen: een oud vinkje blijft zo staan
  const MOVED = { 'budgetenergie.nl': 'budgetthuis.nl', 'deltafiber.nl': 'delta.nl' };
  const moved = id => Object.hasOwn(MOVED, id) ? MOVED[id] : id;
  function loadB() {
    const x = readStore(BKEY) || {};
    return { selected: uniq(strs(x.selected, 1000, 120).map(moved)), custom: strs(x.custom, 200, 80) };
  }
  function saveB(x) { writeStore(BKEY, x); }

  const CATALOG = (Array.isArray(window.VERGEETMIJ_BEDRIJVEN) ? window.VERGEETMIJ_BEDRIJVEN : []).map(g => ({
    cat: g.cat, note: g.note || '', items: g.items.map(([name, domain]) => ({ id: domain, name, domain }))
  }));
  const OWN = 'Zelf toegevoegd';
  const customItem = n => ({ id: 'eigen:' + n.toLowerCase(), name: n, domain: '', custom: true });
  const bGroups = st => st.custom.length ? [{ cat: OWN, note: '', items: st.custom.map(customItem) }, ...CATALOG] : CATALOG;
  const shortName = n => n.replace(/\s*\(.*\)\s*$/, '');
  const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const privacyUrl = i => i.domain ? ENGINES.Google(`privacy site:${i.domain}`) : ENGINES.Google(`privacyverklaring "${i.name}"`);
  const newLink = (url, text) => { const a = document.createElement('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = text; return a; };

  const openCats = new Set();
  let bView = [];

  function renderB() {
    const st = loadB(), sel = new Set(st.selected), q = norm($('b-filter').value.trim());
    const box = $('b-groups');
    box.replaceChildren();
    bView = [];
    bGroups(st).forEach(g => {
      const items = q ? g.items.filter(i => norm(i.name + ' ' + i.domain).includes(q)) : g.items;
      if (!items.length) return;
      const det = document.createElement('details');
      det.className = 'group';
      det.open = !!q || openCats.has(g.cat);
      det.addEventListener('toggle', () => { if (!q) { if (det.open) openCats.add(g.cat); else openCats.delete(g.cat); } });
      const sum = document.createElement('summary');
      const t = document.createElement('span'); t.textContent = g.cat;
      const c = document.createElement('span'); c.className = 'small';
      sum.append(t, c);
      det.append(sum);
      if (g.note) { const p = document.createElement('p'); p.className = 'gdesc'; p.textContent = g.note; det.append(p); }
      items.forEach(i => {
        const row = document.createElement('div');
        row.className = 'bq' + (sel.has(i.id) ? ' on' : '');
        const lab = document.createElement('label');
        const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = sel.has(i.id);
        cb.addEventListener('change', () => {
          const s = loadB(), set = new Set(s.selected);
          if (cb.checked) set.add(i.id); else set.delete(i.id);
          s.selected = [...set]; saveB(s);
          row.classList.toggle('on', cb.checked);
          updateBCounts();
        });
        const nm = document.createElement('span'); nm.textContent = i.name;
        lab.append(cb, nm);
        if (i.domain) { const dm = document.createElement('span'); dm.className = 'dom'; dm.textContent = i.domain; lab.append(dm); }
        const acts = document.createElement('div'); acts.className = 'bacts';
        acts.append(newLink(privacyUrl(i), 'Privacypagina ↗'));
        if (i.custom) {
          const x = document.createElement('button'); x.type = 'button'; x.className = 'linkbtn'; x.textContent = 'Verwijder';
          x.addEventListener('click', () => {
            const s = loadB();
            s.custom = s.custom.filter(n => n.toLowerCase() !== i.name.toLowerCase());
            s.selected = s.selected.filter(id => id !== i.id);
            saveB(s); renderB();
          });
          acts.append(x);
        }
        row.append(lab, acts);
        det.append(row);
      });
      box.append(det);
      bView.push({ ids: g.items.map(i => i.id), small: c });
    });
    if (!box.children.length) { const p = document.createElement('p'); p.className = 'small'; p.textContent = 'Geen bedrijf gevonden. Voeg het hieronder zelf toe.'; box.append(p); }
    updateBCounts();
  }

  function updateBCounts() {
    const st = loadB(), sel = new Set(st.selected);
    const valid = new Set(bGroups(st).flatMap(g => g.items.map(i => i.id)));
    $('b-count').textContent = st.selected.filter(id => valid.has(id)).length;
    bView.forEach(v => {
      const n = v.ids.filter(id => sel.has(id)).length;
      v.small.textContent = n ? `${n} van ${v.ids.length} aangevinkt` : `${v.ids.length} bedrijven`;
    });
  }

  $('b-filter').addEventListener('input', renderB);
  twoClicks($('b-clear'), () => { const s = loadB(); s.selected = []; saveB(s); renderB(); });

  function addCustom() {
    const n = $('b-custom').value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 80);
    if (!n) return;
    const s = loadB();
    if (!s.custom.some(x => x.toLowerCase() === n.toLowerCase())) s.custom.unshift(n);
    const id = customItem(n).id;
    if (!s.selected.includes(id)) s.selected.push(id);
    saveB(s);
    $('b-custom').value = '';
    openCats.add(OWN);
    renderB();
  }
  $('b-add').addEventListener('click', addCustom);
  $('b-custom').addEventListener('keydown', e => { if (e.key === 'Enter') addCustom(); });

  // Alle brieven in één keer maken
  let batch = [];
  function bMsg(text) { $('b-msg').textContent = text; $('b-msg').hidden = !text; }

  $('b-make').addEventListener('click', () => {
    const st = loadB(), sel = new Set(st.selected);
    const chosen = bGroups(st).flatMap(g => g.items).filter(i => sel.has(i.id));
    if (!chosen.length) { bMsg('Vink eerst minimaal één bedrijf aan.'); return; }
    const base = { type: $('b-type').value, name: val('b-name'), email: val('b-email'), extra: val('b-extra') };
    bMsg(base.name && base.email ? '' : 'Let op: vul je naam en e-mailadres in, anders staan er nog [haakjes] in de brieven.');
    // Wat je al had blijft: verstuurde verzoeken, mailadressen, en je eigen aanpassingen als de brief zelf gelijk is
    const old = new Map(batch.map(b => [b.item.id, b])), tracked = load();
    batch = chosen.map(i => {
      const company = shortName(i.name), prev = old.get(i.id);
      if (prev && prev.sent && prev.type === base.type && tracked.some(r => r.sent === prev.sent && r.company === prev.company)) return prev;
      const letter = letterFor({ ...base, company });
      const auto = 'Onderwerp: ' + letter.subject + '\n\n' + letter.body;
      return { item: i, company, type: base.type, letter, auto, text: prev && prev.auto === auto ? prev.text : auto, to: prev ? prev.to : '', sent: '' };
    });
    renderLetters();
    $('b-out').hidden = false;
    $('b-out').scrollIntoView({ behavior: 'smooth' });
  });

  function renderLetters() {
    const box = $('b-letters');
    box.replaceChildren();
    const first = batch.findIndex(b => !b.sent);
    batch.forEach((b, idx) => {
      const det = document.createElement('details');
      det.className = 'group letter-card' + (b.sent ? ' sent' : '');
      if (idx === first) det.open = true;
      const sum = document.createElement('summary');
      const t = document.createElement('span'); t.textContent = b.company;
      const s = document.createElement('span'); s.className = 'small'; s.textContent = b.sent ? 'Verstuurd ✓' : 'Nog versturen';
      // Eerder al verstuurd (bijvoorbeeld voor je de pagina opnieuw opende)? Dan niet per ongeluk nog een keer
      const before = b.sent ? null : sentBefore(b.company, b.type);
      if (before) s.textContent = `Al verstuurd op ${new Date(before.sent).toLocaleDateString('nl-NL')}`;
      sum.append(t, s);

      const inner = document.createElement('div'); inner.className = 'card-inner';
      const p = document.createElement('p'); p.className = 'small';
      p.append('1. ', newLink(privacyUrl(b.item), `Open de privacypagina van ${b.company} ↗`), ' en zoek het e-mailadres of formulier van de privacy-afdeling.');
      const lt = document.createElement('label'); lt.htmlFor = `b-to-${idx}`;
      lt.textContent = '2. E-mailadres privacy-afdeling (gebruikt het bedrijf een formulier, kopieer dan de brief en plak hem daarin)';
      const to = document.createElement('input'); to.id = `b-to-${idx}`; to.type = 'email'; to.maxLength = 120; to.placeholder = 'privacy@bedrijf.nl'; to.value = b.to;
      const ll = document.createElement('label'); ll.htmlFor = `b-letter-${idx}`; ll.textContent = '3. Je brief (je kunt hem nog aanpassen)';
      const ta = document.createElement('textarea'); ta.id = `b-letter-${idx}`; ta.value = b.text;
      const copy = document.createElement('button'); copy.type = 'button'; copy.className = 'btn'; copy.textContent = 'Kopieer';
      const mail = document.createElement('a'); mail.className = 'btn secondary'; mail.textContent = 'Open in mailprogramma';
      const done = document.createElement('button'); done.type = 'button'; done.className = 'btn secondary';
      const setDone = () => { done.textContent = b.sent ? 'In je overzicht ✓' : 'Verstuurd, zet in overzicht'; done.disabled = !!b.sent; };
      setDone();

      const note = document.createElement('p'); note.className = 'small'; note.setAttribute('role', 'status');
      const upd = () => {
        b.to = to.value.trim(); b.text = ta.value;
        setMail(mail, note, b.to, ta.value, b.letter.subject);
      };
      to.addEventListener('input', upd);
      ta.addEventListener('input', upd);
      upd();

      copy.addEventListener('click', () => copyFrom(ta, copy));
      done.addEventListener('click', () => {
        if (b.sent) return;
        const list = load();
        b.sent = new Date().toISOString();
        list.push({ company: b.company, type: b.type, sent: b.sent, status: STATUSES[0] });
        save(list); render();
        setDone();
        det.classList.add('sent'); s.textContent = 'Verstuurd ✓';
        updateBatchCounts();
      });

      inner.append(p, lt, to, ll, ta, copy, mail, done, note);
      det.append(sum, inner);
      box.append(det);
    });
    updateBatchCounts();
  }
  function updateBatchCounts() {
    $('b-made').textContent = batch.length;
    $('b-sent').textContent = batch.filter(b => b.sent).length;
  }

  $('b-download').addEventListener('click', () => {
    const lines = ['Vergeet Mij: AVG-verzoeken', new Date().toLocaleString('nl-NL'), ''];
    batch.forEach(b => {
      lines.push('==================================================', b.company, 'Privacypagina zoeken: ' + privacyUrl(b.item));
      if (b.to) lines.push('E-mailadres privacy-afdeling: ' + b.to);
      lines.push('', b.text, '');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'vergeet-mij-verzoeken.txt'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });

  // Alles wissen wat deze tool in de browser bewaart
  $('wipe-all').addEventListener('click', () => {
    if (!confirmWipe.armed) { confirmWipe.armed = true; $('wipe-all').textContent = 'Weet je het zeker? Klik nogmaals'; setTimeout(() => { confirmWipe.armed = false; $('wipe-all').textContent = 'Wis al mijn gegevens uit deze browser'; }, 4000); return; }
    clearStore([KEY, SKEY, BKEY]);
    batch = []; current = null;
    document.querySelectorAll('input, textarea').forEach(el => { if (el.type === 'checkbox') el.checked = false; else el.value = ''; });
    $('scan-groups').classList.remove('hide-done'); showBusy(null); alertBox(''); $('r-msg').hidden = true;
    currentGroups = []; $('scan').hidden = true; $('letter-box').hidden = true;
    $('mail-letter').href = '#'; $('mail-letter').onclick = null; // hier stond de hele brief in
    $('b-out').hidden = true; $('b-letters').replaceChildren(); bMsg(''); openCats.clear();
    render(); renderB(); confirmWipe.armed = false;
    $('wipe-all').textContent = 'Alles is gewist ✓';
  });
  const confirmWipe = { armed: false };

  $('track-letter').addEventListener('click', () => {
    if (!current) return;
    const l = load();
    l.push({company: current.company || 'Onbekend bedrijf', type: current.type, sent: new Date().toISOString(), status: 'Wacht op antwoord'});
    save(l); render(); show('volg');
    // Een tweede klik zou hetzelfde verzoek dubbel in het overzicht zetten
    $('track-letter').disabled = true; $('track-letter').textContent = 'In je overzicht ✓';
  });
  // Stond de pagina nog open van gisteren, of is er in een ander tabblad iets veranderd? Dan klopt het overzicht weer als je kijkt
  document.querySelector('[data-step=volg]').addEventListener('click', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  render();
  renderB();
})();
