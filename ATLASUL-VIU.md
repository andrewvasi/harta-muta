# Hartopia: „Atlasul viu” (decembrie 2026)

Evoluția interfeței de la „Atlas modern” la un atlas digital viu. Nu e un redesign de la zero: jocurile, întrebările, punctajele, URL-urile și Supabase au rămas neschimbate.

## 1. Audit (ce am găsit)

- **Stil în straturi.** `colaj.css` e baza tuturor celor 50 de pagini. Peste ea vin `acasa.css` (prima pagină), `pagini.css` (ghiduri, paginile jocurilor, cont), `hidro/hidro.css`, `atlas/atlas.css`, `geoexpeditia.css` și stiluri inline mari în `index.html` și `drumul.html`.
- **Două identități.** Pe ecran, cei mai mulți vizitatori vedeau varianta întunecată (`prefers-color-scheme: dark`), iar pe alt sistem de operare apărea varianta „hârtie”. Identitatea de referință (maro închis, crem, coral) depindea deci de setarea telefonului.
- **Navigare inconsecventă.** Bara cu meniu exista doar pe prima pagină. Cele 40 de pagini de ghid sau de joc aveau doar „← Hartopia”, iar hidrografia, Atlasul, GeoExpediția și Drumul aveau fiecare bara lor.
- **Componente nealiniate.** Pe paginile jocurilor butonul era galben, cu majuscule. Ecranul de alegere a zonei păstra banda adezivă și rotirile din Colaj, iar harta „Atinge lumea” avea culori scrise direct (`#FBF3E1`).
- **Elemente fără funcție.** Banda de steaguri era pur decorativă (`aria-hidden`), iar steagurile din hero „pluteau”. Globul era o ilustrație statică.
- **„Știai că…?”** era o listă de propoziții fără loc, fără sursă și fără hartă.
- **Hărțile.** Toate sunt proiectate cu d3 în scripturile din `instrumente/`: lumea în Natural Earth 1, Europa și România istorică în LAEA, iar județele într-o proiecție liniară. Proiecțiile se pot inversa exact, deci cursorul geografic poate afișa coordonate reale.

**Păstrat:** paleta, fonturile Fraunces și Karla, contururile crem cu umbra decalată, mascota, ilustrațiile cardurilor, toate ID-urile folosite de JavaScript, structura secțiunilor.
**Simplificat:** banda de steaguri (steagurile intră în mini-expediție), steagurile plutitoare, „Știai că…?” (înlocuit de „Descoperă”), banda adezivă de pe ecranul zonelor.
**Riscuri tratate:** testele existente (237) trec. Cache-ul e invalidat prin `?v=` pe fișierele modificate. Toate efectele se opresc la `prefers-reduced-motion`. Tema „hârtie” rămâne disponibilă.

## 2. Sistemul de design: `atlas-viu.css`

Se încarcă ultimul, pe toate paginile.

- **Culori** (variabile CSS): Midnight `#17120F`, Deep `#292016`, Cream `#F1E5C8`, Beige `#C9B99A`, Coral `#E96F54`, Terrain `#5D9C78`, Ocean `#398CB3`, Gold `#D1B77A`. Ele alimentează variabilele existente (`--sea`, `--paper`, `--ink`, `--accent`, `--btn`…), așa că tot CSS-ul vechi le folosește automat.
- **Tema implicită** e atlasul de noapte (`@media screen`). La tipar, fișele rămân pe hârtie. `<html data-theme="light">` (din Setări sau din căutare, păstrat în `localStorage["h-tema"]`) aduce varianta „hârtie”.
- **Tipografie:** `--av-fs-*` (etichetă, text, h3, h2, h1, cifre mari), `.av-label` pentru etichete tehnice și `.av-num` pentru cifre mari.
- **Formă și mișcare:** colțuri 8/12/18/24, spațiere pe grila de 8 px, umbră decalată, `:focus-visible` auriu, curbe `--av-ease`.
- **Componente aliniate:** butoane, chip-uri, etichete (`.kicker`), câmpuri, toast, stări de încărcare („curbe de nivel”), variante de răspuns cu animații pentru corect și greșit, bara de progres, harta de joc, ecranul de rezultat, alegerea zonei (cu miniatura continentului).

## 3. Componente noi

| Componentă | Fișier | Cum se folosește |
|---|---|---|
| Bara comună a paginilor | HTML static în fiecare pagină | `.av-bar`: logo, Jocuri, Ghiduri, Atlasul Timpului, La clasă, căutare |
| Căutarea rapidă | `atlas-viu.js` | Ctrl+K, ⌘K, `/` sau orice `[data-av-search]`. Caută jocuri, categorii, regiuni, cele 194 de țări (din `tari.js`), cele 41 de județe și ghidurile. Toate adresele există (verificat de test). |
| Modul concentrare | `atlas-viu.js` + CSS | butoanele `[data-av-focus]`; Esc sau ieșirea din joc îl opresc |
| Cursorul geografic | `atlas-viu.js` + `geo-proiectii.js` | orice `<svg data-proj="lume\|europa\|romania-istoric\|judete">` arată latitudinea, longitudinea, scara în km și nordul |
| Globul viu | `glob.js`, `glob.json` | proiecție ortografică din `harta-lume.json` (`node instrumente/glob-construieste.js`), încărcată după pagină și doar când e vizibilă |
| Mini-expediția | `index.html` | 5 întrebări (3 capitale, 2 steaguri), progres, scor, rezultat |
| Descoperă ceva nou | `index.html` (`DISCOVER`) | 27 de descoperiri reale, fiecare cu tip, coordonate, țară și sursă, plus mini-harta mărită pe loc |

Legături directe noi pe prima pagină: `/?tara=FRA`, `/?cat=ro`, `/?joc=harta&zona=A`, `/?joc=colectie`.

## 4. Teste

`node teste/ruleaza.js` (Playwright). Modulul nou `teste/atlas-viu.js` verifică:

- proiecțiile (ducere-întoarcere), globul (desenare, rotație, panou, tastatură, Esc);
- mini-expediția, „Descoperă”, legăturile directe, căutarea (rezultate, săgeți, Esc, fără rezultate inventate, toate adresele răspund 200);
- cursorul geografic, modul concentrare, tema;
- că toate paginile au sistemul de design, nu derulează orizontal pe telefon și nu au erori.
