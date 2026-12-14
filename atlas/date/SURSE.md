# Atlasul Timpului: date, surse, licențe

| Fișier | Ce conține | Sursă și licență |
|---|---|---|
| `lume/<an>.json` (49 de hărți, -3000…2010) | entitățile politice ale lumii, simplificate | historical-basemaps, Andre Ourednik, GPL-3.0 (`LICENTA-historical-basemaps.txt`) |
| `lume/2026.json` | statele de azi (frontiere de facto) și teritoriile disputate (`dis`) | Natural Earth 1:50m, domeniu public |
| `lume/uscat.json`, `romania/uscat.json` | uscatul, ca fundal | Natural Earth 1:50m, domeniu public |
| `romania/<k>.json` | spațiul românesc la o dată exactă | OpenHistoricalMap, CC0 (câmpul `ohm` = relația sursă); `dacia`, `migratii`, `1300`, `1400`: historical-basemaps |
| `entitati.json` | fișele entităților (tip, perioadă, capitale, conducători, succesori) | redactate de Hartopia după lucrări de sinteză |
| `evenimente.json`, `romania.json` | cronologia și momentele modului România | redactate de Hartopia |
| `erori.json` | greșeli găsite în historical-basemaps, verificate cu puncte aflate departe de frontiere | Hartopia |
| `nume-ro.json` | denumirile românești (`nume-ro-manual.json` + statele de azi din Natural Earth și `tari.js`) | Hartopia; altă limbă = alt fișier `nume-<limbă>.json` |
| `index.json` | lista momentelor și anii în care apare fiecare denumire | generat |

## Câmpurile unei entități
`id`, `n` (denumirea din sursă), `ro` (denumirea românească din OpenHistoricalMap, dacă există), `s` (puterea care o stăpânea), `t` (tip: clasificare automată după denumire; fișele din `entitati.json` au prioritate), `b` (certitudinea graniței: 1 aproximativă, 2 moderată, 3 stabilită prin tratate), `l` (nivel OpenHistoricalMap: 2 stat, 3 stat vasal sau constitutiv, 4 provincie), `d` (valabilitatea conturului), `wd` (Wikidata), `w` (Wikipedia), `p0`/`p1` (geometria pe două niveluri de detaliu), `lp` (punctul pentru etichetă).

## Reguli
- Nu interpolăm granițe între hărți: aplicația arată cel mai apropiat moment documentat și spune asta.
- Nu corectăm geometria sursei: erorile găsite sunt listate în `erori.json` și afișate lângă hartă.
- Popoarele și culturile fără stat (tipul `popor`) sunt desenate estompat, nu ca state.

Reconstruirea datelor: `instrumente/atlas-construieste.js`.
