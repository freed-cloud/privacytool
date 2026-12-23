# Taken voor de verbeter-agent (Vergeet Mij)

Bovenste open taak eerst. Afgevinkt = klaar en in een pull request.

## 1. Kapot of onjuist

- [x] De scanstatus werd bewaard onder de hele zoeklink, met naam, e-mailadres en telefoonnummer erin. SECURITY.md zei dat die niet bewaard worden. Nu alleen een code; oude opslag wordt omgezet.
- [x] Niets of Gevonden klikken klapte de geopende groep dicht.
- [x] Alleen een achternaam gaf 0 zoekopdrachten, alleen een voornaam met woonplaats gaf een zoekopdracht zonder naam.
- [x] Meisjesnaam werd niet met de voornaam gezocht. +31 (0)6 gaf een verkeerd nummer.
- [x] Termijn van een maand klopte niet aan het eind van de maand, en stond op de laatste dag al op verlopen.
- [x] Opslag vol, geblokkeerd of beschadigd: verzoek verdween of de knop deed niets.

## 2. Betrouwbaarheid

- [ ] `bedrijven.js`: van elk bedrijf nakijken of de website nog klopt en het bedrijf nog bestaat.
- [ ] Personenzoekers en bedrijvengidsen in `app.js` (`NL_PEOPLE`, `NL_COMPANY`): bestaan de sites nog?
- [ ] Links in stap 1 en 3 (Autoriteit Persoonsgegevens, Resultaten over jou, Mozilla Monitor) nakijken.
- [ ] Mailprogramma's kunnen een lange brief in een maillink afkappen. Testen op Windows en telefoon.

## 3. Afwerking

- [x] Telefoon: overzicht liep buiten beeld, status was onleesbaar en de scanbalk bedekte het grootste deel van het scherm.
- [ ] "Verberg wat al gecontroleerd is" verbergt alleen Niets, niet Gevonden. Tekst of gedrag aanpassen.
- [ ] Plannen uit de README (directe privacy-adressen, Engels en Duits, herinnering) zijn nieuwe functies: keuze van Freddy.
