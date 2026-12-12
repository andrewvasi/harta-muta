# Prima pagină Hartopia: redesign (decembrie 2026)

## 1. Audit (ce era înainte)

- `index.html` e și prima pagină, și aplicația de joc: ecranele `#home`, `#play`, `#end`, `#cont`, `#duel`, `#col`, `#acct`, `#boards` se schimbă din JS (`show()`), fără reîncărcare.
- Stilul vine din trei straturi: CSS-ul vechi din pagină (mai multe teme suprapuse), apoi `colaj.css` (tema „Colaj de explorator”: hârtie, bandă adezivă, ștampile, font de mașină de scris).
- Probleme găsite:
  - Bara de sus amesteca logo-ul cu setările de joc (Cronometru / Muzică / Sunet) și nu avea navigare. Pe telefon ocupa două rânduri.
  - Nu avea ierarhie: hero, trasee, quiz, misiune, hartă, 15 bilete de joc, România, curiozitate, cifre și profesori aveau toate aceeași greutate vizuală (chenar negru, umbră tare, rotiri).
  - Biletele rotite, banda adezivă și cele patru familii de fonturi dădeau un aer de proiect școlar, nu de produs.
  - Provocarea zilei apărea de două ori (card „Misiunea zilei” și primul bilet), fără dată sau numărătoare inversă.
  - Lipseau o secțiune de jocuri recomandate, categorii și o zonă clară de resurse.
  - Titlul principal (`h1`) era logo-ul, nu mesajul paginii.

## 2. Direcția de design: „Atlas modern”

Evoluție a identității Colaj, nu înlocuire, ca restul platformei (ghiduri, GeoExpediția, Drumul, ecranele de joc) să rămână în aceeași familie.

- **Păstrăm:** paleta (hârtie `#FBF4E3`, cerneală `#2B2118`, teracotă `#C4432B`, albastru `#1F5F87`, galben `#E6B13A`, verde), fonturile găzduite local (Fraunces pentru titluri, Karla pentru text), contururile de cerneală, mascota, modul întunecat.
- **Renunțăm (pe prima pagină):** rotiri, bandă adezivă, fontul de mașină de scris, fontul scris de mână, grila de hârtie apăsată.
- **Sistem:** colțuri rotunjite (10 / 16 / 24 px), contur de 2 px, umbră decalată moderată (3–6 px), spațiere pe grilă de 8 px, lățime maximă 1240 px, titluri de secțiune cu „kicker”.
- **Mișcare:** apariție la derulare, ridicare la hover, bandă de steaguri, toate oprite la `prefers-reduced-motion`.

## 3. Structura nouă

1. **Navigare:** logo, linkuri (Jocuri, Provocarea zilei, Harta lumii, România, Ghiduri, La clasă), cont, setări de joc într-un meniu separat, meniu „hamburger” pe telefon.
2. **Hero:** `h1` cu mesajul, CTA principal „Joacă acum”, CTA secundar „Provocarea zilei”, și o întrebare reală jucabilă direct în hero, cu mascota.
3. **Jocuri recomandate:** 4 carduri mari ilustrate (Capitale, Găsește pe hartă, Steaguri, Duel), cu recordul personal.
4. **Categorii:** Lumea, România, Pe hartă, Cu prietenii (cu număr de jocuri), care filtrează catalogul complet de dedesubt.
5. **Provocarea zilei:** GeoExpediția cu data, numărătoare inversă, starea de azi, obiectivul zilnic și „Știai că…?”.
6. **Explorare:** harta interactivă „Atinge lumea” și „Explorează România”.
7. **Resurse educaționale:** zona pentru profesori, ghiduri, Hartopia în cifre.
8. **Footer:** CTA final, coloane de linkuri, nota despre date.

## 4. Implementare

- Fișier nou `acasa.css`, încărcat doar de `index.html`, după `colaj.css`. Restul paginilor nu se schimbă.
- Toate ID-urile pe care le folosește JS-ul sunt păstrate. JS nou doar pentru navigare, setări, carduri recomandate, categorii, dată și numărătoare inversă.
- Fără dependențe noi și fără backend nou.
