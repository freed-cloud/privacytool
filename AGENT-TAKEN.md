# Taken voor de verbeter-agent (Vergeet Mij)

Bovenste open taak eerst. Afgevinkt = klaar en in een pull request.

## 1. Kapot of onjuist

- [x] De scanstatus werd bewaard onder de hele zoeklink, met naam, e-mailadres en telefoonnummer erin. SECURITY.md zei dat die niet bewaard worden. Nu alleen een code; oude opslag wordt omgezet.
- [x] Niets of Gevonden klikken klapte de geopende groep dicht.
- [x] Alleen een achternaam gaf 0 zoekopdrachten, alleen een voornaam met woonplaats gaf een zoekopdracht zonder naam.
- [x] Meisjesnaam werd niet met de voornaam gezocht. +31 (0)6 gaf een verkeerd nummer.
- [x] Termijn van een maand klopte niet aan het eind van de maand, en stond op de laatste dag al op verlopen.
- [x] Opslag vol, geblokkeerd of beschadigd: verzoek verdween of de knop deed niets.
- [x] Opnieuw op Maak verzoeken klikken zette verstuurde brieven terug op Nog versturen en wiste mailadressen en aangepaste teksten. Een bedrijf kon zo twee keer een verzoek krijgen.
- [x] Verwijderverzoek vanuit de scan: de brief en het mailadres van het vorige bedrijf bleven staan. Het overzicht nam de naam uit het veld, niet uit de brief.
- [x] Twee tabbladen open: Wis of een andere status kon bij het verkeerde bedrijf terechtkomen.
- [x] Open volgende deed aan het eind niets zichtbaars: de melding stond boven aan de pagina.
- [x] Kopieer zei altijd Gekopieerd, ook als het mislukte. Alles wissen liet Verberg stil aan staan.
- [x] Telefoonnummer ingevuld als 0612345678: Bing, DuckDuckGo en de personenzoekers zochten alleen op +31612345678. Bij een buitenlands nummer of tekst zochten ze op "undefined".
- [x] Meisjesnaam met tussenvoegsel ("van Dijk") werd los gezocht, zonder voornaam.
- [x] Termijn die in het weekend eindigt loopt door tot maandag (EDPB-richtsnoeren 01/2022, punt 161). Status Verlengd door bedrijf geeft drie maanden.
- [x] Stap 4: twee keer op Zet in mijn overzicht klikken gaf twee regels, en er was geen waarschuwing als een bedrijf al zo'n verzoek kreeg.

## 2. Betrouwbaarheid

- [x] Bedrijvenlijst nagezocht op gestopte en hernoemde bedrijven (25 december 2026). Relatieplanet eruit (gestopt op 1 juli 2021), Budget Energie heet nu Budget Thuis, Caiway hoort nu bij DELTA (delta.nl), Anderzorg en ZEKUR vermeld bij Menzis en Univé.
- [x] Personenzoekers en bedrijvengidsen nagezocht: nummerzoeker.nl geeft geen enkel resultaat in de zoekmachine, vervangen door telefoonboek.nl. cylex.nl toegevoegd.
- [x] Maillink langer dan ongeveer 2000 tekens doet op Windows niets. Een lange brief gaat nu naar het klembord, met uitleg.
- [x] Scan: opencompanies.nl (foutpagina 404) en bedrijvenbase.nl (nu een blog, bedrijfspagina's weg) gaven alleen nog dode resultaten en zijn eruit (1 januari 2027, in Chrome geopend). Geen vervanger gevonden: bedrijvenregister.nl ging ook niet open (naam niet gevonden).
- [ ] gevonden.cc laadde op 1 januari 2027 niet, ook niet bij een nieuwe poging. Nog een keer proberen; blijft hij weg, dan uit de scan en uit `bedrijven.js`.
- [ ] De websites zelf openen: op 1 januari 2027 zijn 28 bedrijven en de personenzoekers geopend (telecom, energie, reizen, werk en meer; lijst in het pull request). De rest nog niet. hinge.co mag de agent niet openen. oozo.nl toont eerst een browsercontrole.
- [x] Wis scan, Vinkjes weghalen en Wis in het overzicht vragen een tweede klik, want terughalen kan niet.
- [x] Link naar de Autoriteit Persoonsgegevens in stap 3 geopend: werkte, maar was geschreven voor organisaties. Gaat nu naar hun pagina voor slachtoffers.
- [ ] Maillink op Windows en telefoon met de hand proberen.
- [x] De tests draaien nu ook op GitHub bij elk pull request.
- [x] Feestdagen telden niet mee in de termijn: een verzoek van 1 december stond op 2 januari al op verlopen, terwijl het bedrijf tot maandag 4 januari heeft. Nu tellen de feestdagen uit de Algemene termijnenwet mee.
- [x] Bleef de pagina open staan, dan bleef het overzicht in stap 5 op de stand van gisteren, en zag je niet wat je in een ander tabblad had toegevoegd.
- [x] Na Wis al mijn gegevens zat de brief met je naam en e-mailadres nog in de verborgen mailknop, tot je de pagina sloot.
- [x] KopieID-app en Mozilla Monitor bestaan nog (30 december 2026, via Rijksoverheid en Mozilla).
- [x] Vraagt een bedrijf om bewijs wie je bent, dan kan de termijn stilstaan (EDPB-richtsnoeren 01/2022, punt 159). Nieuwe status Bedrijf wacht op mij: de dagen komen bij de termijn.

## 3. Afwerking

- [x] Telefoon: overzicht liep buiten beeld, status was onleesbaar en de scanbalk bedekte het grootste deel van het scherm.
- [x] "Verberg wat al gecontroleerd is" verborg alleen Niets, niet Gevonden. De tekst zegt nu wat er gebeurt.
- [ ] Plannen uit de README (directe privacy-adressen, Engels en Duits, herinnering) zijn nieuwe functies: keuze van Freddy.
