// Catalog comun: insigne și niveluri (folosit de joc și de pagina de profil).
(function () {
  var BADGES = [
    { id: 'first', name: 'Prima rundă', desc: 'Termină o rundă' },
    { id: 's3', name: '3 zile la rând', desc: 'Joacă 3 zile la rând' },
    { id: 's5', name: '5 zile la rând', desc: 'Joacă 5 zile la rând' },
    { id: 's7', name: '7 zile la rând', desc: 'Joacă 7 zile la rând' },
    { id: 'daily', name: 'Provocarea zilei', desc: 'Termină provocarea zilei' },
    { id: 'fix', name: 'Greșeli corectate', desc: 'Repetă greșelile fără nicio eroare' },
    { id: 'p-capitale', name: '10 din 10 la Capitale', desc: 'Scor perfect la Capitale' },
    { id: 'p-judete', name: '10 din 10 la Județe', desc: 'Scor perfect la Reședințe de județ' },
    { id: 'p-compara', name: '10 din 10 la Mai mare', desc: 'Scor perfect la Mai mare, mai mic' },
    { id: 'p-continente', name: '10 din 10 la Continente', desc: 'Scor perfect la Continente' },
    { id: 'p-steaguri', name: '10 din 10 la Steaguri', desc: 'Scor perfect la Steaguri' },
    { id: 'col50', name: 'Colecționar', desc: 'Ai descoperit 50 de țări în colecție' },
    { id: 'col194', name: 'Toată lumea', desc: 'Ai descoperit toate cele 194 de țări' },
    { id: 'p-viata', name: '15 la 3 vieți', desc: 'Nimerește 15 întrebări la modul 3 vieți' },
    { id: 'p-vecini', name: '10 din 10 la Vecinii', desc: 'Scor perfect la Vecinii' },
    { id: 'p-romania', name: '10 din 10 la România', desc: 'Scor perfect la Cunoaște România' },
    { id: 'p-harta', name: '10 din 10 pe hartă', desc: 'Scor perfect la Găsește pe hartă' },
    { id: 'p-harta-judete', name: '10 din 10 la Județe pe hartă', desc: 'Scor perfect la Județele pe hartă' },
    { id: 'p-munti', name: '10 din 10 la Munți', desc: 'Scor perfect la Munții României' },
    { id: 'p-fluvii', name: 'Fluviile Europei', desc: 'Scor perfect la Fluviile Europei' },
    { id: 'p-lacuri', name: 'Lacurile Europei', desc: 'Scor perfect la Lacurile Europei' },
    { id: 'p-mari', name: 'Mările Europei', desc: 'Scor perfect la Mările Europei' }
  ];
  var LEVELS = [[0, 'Turist'], [100, 'Explorator'], [250, 'Navigator'], [500, 'Cartograf'], [900, 'Geograf'], [1500, 'Profesor'], [2500, 'Maestru'], [4000, 'Legendă']];
  window.HM_CATALOG = { badges: BADGES, levels: LEVELS };
})();
