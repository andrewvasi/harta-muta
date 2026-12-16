// Proiecțiile hărților Hartopia și inversele lor (pixeli din SVG ↔ latitudine/longitudine).
// Parametrii sunt cei din scripturile care au construit hărțile (instrumente/*-construieste.js, d3-geo).
// Merge în browser (window.HartopiaGeo) și în Node (require).
(function (root) {
  var R = Math.PI / 180;
  function ne1Raw(l, p) {
    var p2 = p * p, p4 = p2 * p2;
    return [l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))),
      p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))];
  }
  function ne1RawInv(x, y) {
    var p = y, i = 25, d, p2, p4;
    do {
      p2 = p * p; p4 = p2 * p2;
      p -= d = (p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))) - y) /
        (1.007226 + p2 * (0.015085 * 3 + p4 * (-0.044475 * 7 + 0.028874 * 9 * p2 - 0.005916 * 11 * p4)));
    } while (Math.abs(d) > 1e-6 && --i > 0);
    p2 = p * p;
    return [x / (0.8707 + p2 * (-0.131979 + p2 * (-0.013791 + p2 * p2 * p2 * (0.003971 - 0.001529 * p2)))), p];
  }
  // Natural Earth 1, fitWidth(1000) pe toată sfera: harta-lume.json, atlas/date/lume
  function ne1(k, tx, ty) {
    return {
      fwd: function (lat, lon) { var r = ne1Raw(lon * R, lat * R); return [tx + k * r[0], ty - k * r[1]]; },
      inv: function (x, y) {
        var r = ne1RawInv((x - tx) / k, (ty - y) / k), lat = r[1] / R, lon = r[0] / R;
        return (Math.abs(lat) > 90 || Math.abs(lon) > 180 || isNaN(lat)) ? null : [lat, lon];
      }
    };
  }
  // Lambert azimutală echivalentă centrată în (lat0, lon0): hidro (52°N 10°E), atlas România (46°N 25°E)
  function laea(lat0, lon0, k, tx, ty) {
    var s0 = Math.sin(lat0 * R), c0 = Math.cos(lat0 * R);
    return {
      fwd: function (lat, lon) {
        var p = lat * R, l = (lon - lon0) * R, cp = Math.cos(p), sp = Math.sin(p), cl = Math.cos(l);
        var kk = Math.sqrt(2 / (1 + s0 * sp + c0 * cp * cl));
        return [tx + k * kk * cp * Math.sin(l), ty - k * kk * (c0 * sp - s0 * cp * cl)];
      },
      inv: function (x, y) {
        var X = (x - tx) / k, Y = (ty - y) / k, rho = Math.sqrt(X * X + Y * Y);
        if (rho > 2) return null;
        if (rho < 1e-12) return [lat0, lon0];
        var c = 2 * Math.asin(rho / 2), sc = Math.sin(c), cc = Math.cos(c);
        var lat = Math.asin(cc * s0 + Y * sc * c0 / rho) / R;
        var lon = lon0 + Math.atan2(X * sc, rho * c0 * cc - Y * s0 * sc) / R;
        if (lon > 180) lon -= 360; if (lon < -180) lon += 360;
        return [lat, lon];
      }
    };
  }
  // harta județelor și relieful din index.html: proj(lat, lon) = [23.7 + (lon - 20.26) * 79.8, 6 + (48.27 - lat) * 113.5]
  var roLin = {
    fwd: function (lat, lon) { return [23.7 + (lon - 20.26) * 79.8, 6 + (48.27 - lat) * 113.5]; },
    inv: function (x, y) { return [48.27 - (y - 6) / 113.5, 20.26 + (x - 23.7) / 79.8]; }
  };
  var P = {
    lume: ne1(182.78964407016804, 500, 259.9982544540716),
    europa: laea(52, 10, 783.6547698307351, 420.08348145604197, 439.4447233215759),
    'romania-istoric': laea(46, 25, 5908.672198164338, 496.1934258982423, 410.3026772965984),
    judete: roLin
  };
  function dist(a, b) {   // km, pe sferă
    var d1 = (b[0] - a[0]) * R, d2 = (b[1] - a[1]) * R;
    var h = Math.sin(d1 / 2) * Math.sin(d1 / 2) + Math.cos(a[0] * R) * Math.cos(b[0] * R) * Math.sin(d2 / 2) * Math.sin(d2 / 2);
    return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function fmt(lat, lon) {
    function dm(v, pos, neg) { var a = Math.abs(v), d = Math.floor(a), m = Math.floor((a - d) * 60); return d + '°' + (m < 10 ? '0' : '') + m + '′' + (v >= 0 ? pos : neg); }
    return dm(lat, 'N', 'S') + ' ' + dm(lon, 'E', 'V');
  }
  var api = { proj: P, dist: dist, fmt: fmt };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.HartopiaGeo = api;
})(this);
