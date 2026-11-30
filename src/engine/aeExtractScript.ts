/**
 * ExtendScript (ES3) qui lit les calques sélectionnés dans After Effects et les décrit
 * pour le Studio (format ELASTICMOTION_AE_V2) :
 *  - tout est ramené à des vecteurs purs : les textes sont convertis en contours
 *    (une forme par lettre, trous compris), les .ai en calques de formes
 *  - tracés en coordonnées de la compo, un élément SVG par groupe / lettre
 * Toutes les coordonnées sont celles de la compo (parents compris), à l'instant courant.
 *
 * Le même cœur sert à trois endroits :
 *  - le bouton « Récupérer d'AE » du Studio (exécuté via AppleScript, renvoie le JSON)
 *  - le panneau AE « ElasticMotion Studio » (dépose le JSON et ouvre le Studio)
 *  - le script autonome ElasticMotion_Depuis_AE.jsx (fenêtre Copier / Enregistrer)
 */

export const STUDIO_URL = 'http://localhost:3000';

const CORE = String.raw`
function __emToJSON(v) {
  if (v === null || v === undefined) return "null";
  var t = typeof v, i, a = [];
  if (t === "number") return isFinite(v) ? String(Math.round(v * 1000) / 1000) : "0";
  if (t === "boolean") return v ? "true" : "false";
  if (t === "string") {
    var s = "", c, n;
    for (i = 0; i < v.length; i++) {
      c = v.charAt(i); n = v.charCodeAt(i);
      if (c === "\\") s += "\\\\";
      else if (c === "\"") s += "\\\"";
      else if (n === 13 || n === 10 || n === 3) s += "\\n";
      else if (n < 32 || n === 8232 || n === 8233) s += "\\u" + ("0000" + n.toString(16)).slice(-4);
      else s += c;
    }
    return "\"" + s + "\"";
  }
  if (v instanceof Array) { for (i = 0; i < v.length; i++) a.push(__emToJSON(v[i])); return "[" + a.join(",") + "]"; }
  for (i in v) if (v.hasOwnProperty(i)) a.push(__emToJSON(String(i)) + ":" + __emToJSON(v[i]));
  return "{" + a.join(",") + "}";
}

function __emExtract() {
  var comp = app.project.activeItem;
  if (!(comp instanceof CompItem)) return { error: "Ouvre une composition dans After Effects, sélectionne un calque, puis réessaie." };
  var sel = [], i, j;
  for (i = 0; i < comp.selectedLayers.length; i++) sel.push(comp.selectedLayers[i]);
  if (!sel.length) return { error: "Aucun calque sélectionné dans « " + comp.name + " ». Sélectionne un ou plusieurs calques (texte, forme ou Illustrator)." };
  sel.sort(function (a, b) { return a.index - b.index; });
  var t = comp.time;

  // ---- matrices 2D [a, b, c, d, tx, ty]
  function mMul(m1, m2) {
    return [m1[0] * m2[0] + m1[2] * m2[1], m1[1] * m2[0] + m1[3] * m2[1],
            m1[0] * m2[2] + m1[2] * m2[3], m1[1] * m2[2] + m1[3] * m2[3],
            m1[0] * m2[4] + m1[2] * m2[5] + m1[4], m1[1] * m2[4] + m1[3] * m2[5] + m1[5]];
  }
  function mPt(m, x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; }
  function mVec(m, x, y) { return [m[0] * x + m[2] * y, m[1] * x + m[3] * y]; }
  function compose(pos, rotDeg, scale, anchor) {
    var r = (rotDeg || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
    var sx = (scale ? scale[0] : 100) / 100, sy = (scale && scale.length > 1 ? scale[1] : 100) / 100;
    return mMul([c, s, -s, c, pos[0], pos[1]], [sx, 0, 0, sy, -anchor[0] * sx, -anchor[1] * sy]);
  }
  function val(p) { try { return p.valueAtTime(t, false); } catch (e) { return p.value; } }
  function layerMatrix(L, depth) {
    var tf = L.property("ADBE Transform Group"), pos;
    var posProp = tf.property("ADBE Position");
    if (posProp.dimensionsSeparated) pos = [val(tf.property("ADBE Position_0")), val(tf.property("ADBE Position_1"))];
    else pos = val(posProp);
    var m = compose(pos, val(tf.property("ADBE Rotate Z")), val(tf.property("ADBE Scale")), val(tf.property("ADBE Anchor Point")));
    if (L.parent && (depth || 0) < 30) m = mMul(layerMatrix(L.parent, (depth || 0) + 1), m);
    return m;
  }
  function groupMatrix(g) {
    var tf = g.property("ADBE Vector Transform Group");
    if (!tf) return [1, 0, 0, 1, 0, 0];
    var a = [0, 0], p = [0, 0], s = [100, 100], r = 0;
    try { a = val(tf.property("ADBE Vector Anchor")); } catch (e1) {}
    try { p = val(tf.property("ADBE Vector Position")); } catch (e2) {}
    try { s = val(tf.property("ADBE Vector Scale")); } catch (e3) {}
    try { r = val(tf.property("ADBE Vector Rotation")); } catch (e4) {}
    return compose(p, r, s, a);
  }
  function hex(arr) {
    if (!arr || arr.length < 3) return "#A6F4FF";
    var o = "#", k, n, h;
    for (k = 0; k < 3; k++) { n = Math.round(Math.max(0, Math.min(1, arr[k])) * 255); h = n.toString(16); o += h.length < 2 ? "0" + h : h; }
    return o.toUpperCase();
  }
  function f2(n) { return (Math.round(n * 100) / 100).toString(); }

  var minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  function track(x, y) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }

  // ---- tracés → SVG (coordonnées compo)
  var svgParts = [];
  function shapeToD(sh, m) {
    if (!sh || !sh.vertices || sh.vertices.length < 2) return "";
    var V = sh.vertices, I = sh.inTangents, O = sh.outTangents, k;
    var p0 = mPt(m, V[0][0], V[0][1]); track(p0[0], p0[1]);
    var d = "M" + f2(p0[0]) + " " + f2(p0[1]);
    function seg(a, b) {
      var pa = mPt(m, V[a][0], V[a][1]), pb = mPt(m, V[b][0], V[b][1]);
      var o = O && O[a] ? mVec(m, O[a][0], O[a][1]) : [0, 0], n = I && I[b] ? mVec(m, I[b][0], I[b][1]) : [0, 0];
      track(pb[0], pb[1]); track(pa[0] + o[0], pa[1] + o[1]); track(pb[0] + n[0], pb[1] + n[1]);
      d += " C" + f2(pa[0] + o[0]) + " " + f2(pa[1] + o[1]) + " " + f2(pb[0] + n[0]) + " " + f2(pb[1] + n[1]) + " " + f2(pb[0]) + " " + f2(pb[1]);
    }
    for (k = 1; k < V.length; k++) seg(k - 1, k);
    if (sh.closed) { seg(V.length - 1, 0); d += " Z"; }
    return d;
  }
  function rectShape(c, size, r) {
    var hw = size[0] / 2, hh = size[1] / 2, x = c[0], y = c[1];
    r = Math.max(0, Math.min(r || 0, hw, hh));
    if (r < 0.2) return { vertices: [[x - hw, y - hh], [x + hw, y - hh], [x + hw, y + hh], [x - hw, y + hh]], inTangents: [], outTangents: [], closed: true };
    var k = 0.5523 * r;
    return { vertices: [[x - hw + r, y - hh], [x + hw - r, y - hh], [x + hw, y - hh + r], [x + hw, y + hh - r], [x + hw - r, y + hh], [x - hw + r, y + hh], [x - hw, y + hh - r], [x - hw, y - hh + r]],
             inTangents: [[-k, 0], [0, 0], [0, -k], [0, 0], [k, 0], [0, 0], [0, k], [0, 0]],
             outTangents: [[0, 0], [k, 0], [0, 0], [0, k], [0, 0], [-k, 0], [0, 0], [0, -k]], closed: true };
  }
  function ellipseShape(c, size) {
    var rx = size[0] / 2, ry = size[1] / 2, kx = rx * 0.5523, ky = ry * 0.5523, x = c[0], y = c[1];
    return { vertices: [[x, y - ry], [x + rx, y], [x, y + ry], [x - rx, y]],
             inTangents: [[-kx, 0], [0, -ky], [kx, 0], [0, ky]], outTangents: [[kx, 0], [0, ky], [-kx, 0], [0, -ky]], closed: true };
  }
  function starShape(type, n, c, rot, outer, inner) {
    n = Math.max(3, Math.round(n));
    var total = type === 1 ? n * 2 : n, base = ((rot || 0) - 90) * Math.PI / 180, V = [], k, a, r;
    for (k = 0; k < total; k++) { a = base + k / total * Math.PI * 2; r = type === 1 && k % 2 ? inner : outer; V.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
    return { vertices: V, inTangents: [], outTangents: [], closed: true };
  }
  var curName = "Forme", nameCount = {};
  function svgId() {
    var base = String(curName).replace(/[^A-Za-z0-9_\-]+/g, "_").replace(/^_+|_+$/g, "") || "Forme";
    if (/^[0-9\-]/.test(base)) base = "L_" + base;
    nameCount[base] = (nameCount[base] || 0) + 1;
    return base + "_" + nameCount[base];
  }
  function push(d, fill, stroke, sw) {
    if (!d) return;
    var a = ' id="' + svgId() + '" d="' + d + '" fill="' + (fill || "none") + '"';
    if (stroke && sw > 0) a += ' stroke="' + stroke + '" stroke-width="' + f2(sw) + '"';
    if (!fill && !(stroke && sw > 0)) a = a.replace(/ fill="none"$/, ' fill="#A6F4FF"');
    svgParts.push("<path" + a + "/>");
  }
  function scale1(m) { return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])); }
  function scan(contents, m, inFill, inStroke, inSw) {
    if (!contents) return;
    var fill = null, stroke = null, sw = 0, hasF = false, hasS = false, k, p;
    for (k = 1; k <= contents.numProperties; k++) {
      p = contents.property(k);
      if (!p.enabled) continue;
      if (p.matchName === "ADBE Vector Graphic - Fill" && !hasF) { try { fill = hex(val(p.property("ADBE Vector Fill Color"))); hasF = true; } catch (e) {} }
      else if (p.matchName === "ADBE Vector Graphic - Stroke" && !hasS) { try { stroke = hex(val(p.property("ADBE Vector Stroke Color"))); sw = val(p.property("ADBE Vector Stroke Width")) * scale1(m); hasS = true; } catch (e) {} }
    }
    if (!hasF) fill = hasS ? null : inFill;
    if (!hasS) { stroke = inStroke; sw = inSw; }
    // tous les tracés d'un même groupe = un seul élément (une lettre et ses trous)
    var ds = [];
    for (k = 1; k <= contents.numProperties; k++) {
      p = contents.property(k);
      if (!p.enabled) continue;
      try {
        if (p.matchName === "ADBE Vector Group") scan(p.property("ADBE Vectors Group"), mMul(m, groupMatrix(p)), fill, stroke, sw);
        else if (p.matchName === "ADBE Vector Shape - Group") ds.push(shapeToD(val(p.property("ADBE Vector Shape")), m));
        else if (p.matchName === "ADBE Vector Shape - Rect") ds.push(shapeToD(rectShape(val(p.property("ADBE Vector Rect Position")), val(p.property("ADBE Vector Rect Size")), val(p.property("ADBE Vector Rect Roundness"))), m));
        else if (p.matchName === "ADBE Vector Shape - Ellipse") ds.push(shapeToD(ellipseShape(val(p.property("ADBE Vector Ellipse Position")), val(p.property("ADBE Vector Ellipse Size"))), m));
        else if (p.matchName === "ADBE Vector Shape - Star") {
          var inner = 0; try { inner = val(p.property("ADBE Vector Star Inner Radius")); } catch (e) {}
          ds.push(shapeToD(starShape(val(p.property("ADBE Vector Star Type")), val(p.property("ADBE Vector Star Points")), val(p.property("ADBE Vector Star Position")), val(p.property("ADBE Vector Star Rotation")), val(p.property("ADBE Vector Star Outer Radius")), inner), m));
        }
      } catch (e) {}
    }
    var dj = []; for (k = 0; k < ds.length; k++) if (ds[k]) dj.push(ds[k]);
    if (dj.length) push(dj.join(" "), fill, stroke, sw);
  }
  function scanShapeLayer(S) { scan(S.property("ADBE Root Vectors Group"), layerMatrix(S), null, null, 0); }

  // Crée un calque de formes temporaire (contours du texte / du .ai), le lit puis le supprime.
  function viaTempShapes(L, names, fallbackId) {
    var cmd = 0, k;
    for (k = 0; k < names.length && !cmd; k++) { try { cmd = app.findMenuCommandId(names[k]); } catch (e) {} }
    if (!cmd) cmd = fallbackId;
    for (k = 1; k <= comp.numLayers; k++) comp.layer(k).selected = false;
    L.selected = true;
    var n0 = comp.numLayers, wasOn = L.enabled, S = null;
    try { app.executeCommand(cmd); } catch (e) {}
    if (comp.numLayers > n0) S = comp.layer(L.index - 1);
    L.enabled = wasOn;
    if (!S || S === L || !(S instanceof ShapeLayer)) return false;
    try { scanShapeLayer(S); } catch (e) {}
    try { S.remove(); } catch (e) {}
    return true;
  }

  var out = {
    format: "ELASTICMOTION_AE_V2",
    comp: { id: comp.id, name: comp.name, width: comp.width, height: comp.height, fps: comp.frameRate, duration: comp.duration, time: t },
    layers: []
  };
  for (i = 0; i < sel.length; i++) {
    var lid = 0; try { lid = sel[i].id; } catch (e) {}
    var kind = "other";   // pas de ternaire imbriqué avec instanceof : ExtendScript le calcule mal
    if (sel[i] instanceof TextLayer) kind = "text"; else if (sel[i] instanceof ShapeLayer) kind = "shape";
    out.layers.push({ id: lid, index: sel[i].index, name: sel[i].name, kind: kind });
  }

  {
    var sel0 = sel.slice(0);
    app.beginUndoGroup("ElasticMotion : lecture des calques");
    try {
      for (i = 0; i < sel0.length; i++) {
        var L = sel0[i];
        curName = L.name;
        if (L instanceof ShapeLayer) scanShapeLayer(L);
        else if (L instanceof TextLayer) viaTempShapes(L, ["Create Shapes from Text", "Créer des formes à partir du texte", "Créer des formes à partir d'un texte"], 3781);
        else {
          var masks = L.property("ADBE Mask Parade");
          if (masks && masks.numProperties > 0) {
            var LM = layerMatrix(L);
            for (j = 1; j <= masks.numProperties; j++) { try { push(shapeToD(val(masks.property(j).property("ADBE Mask Shape")), LM), "#A6F4FF", null, 0); } catch (e) {} }
          } else viaTempShapes(L, ["Create Shapes from Vector Layer", "Créer des formes à partir du calque vectoriel", "Creer des formes a partir du calque vectoriel"], 3973);
        }
      }
    } finally {
      for (j = 1; j <= comp.numLayers; j++) comp.layer(j).selected = false;
      for (j = 0; j < sel0.length; j++) { try { sel0[j].selected = true; } catch (e) {} }
      app.endUndoGroup();
    }
    if (!svgParts.length) return { error: "Aucun tracé trouvé dans la sélection. Sélectionne un calque texte, un calque de forme ou un calque Illustrator (.ai)." };
    out.mode = "svg";
  }
  if (minX > maxX) return { error: "Impossible de mesurer la sélection." };
  out.bounds = { left: minX, top: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
  if (out.mode === "svg") {
    out.svgMarkup = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + f2(minX) + " " + f2(minY) + " " + f2(Math.max(1, maxX - minX)) + " " + f2(Math.max(1, maxY - minY)) + '">' + svgParts.join("") + "</svg>";
  }
  return out;
}
`;

/** Script exécuté par le Studio via AppleScript : renvoie le JSON (ou {error}). */
export function buildPullSelectionScript(): string {
  return `${CORE}
(function () {
  var r;
  try { r = __emExtract(); } catch (e) { r = { error: String(e) + (e.line ? " (ligne " + e.line + ")" : "") }; }
  return __emToJSON(r);
})();`;
}

/** Script autonome (Fichier › Scripts › Exécuter) : fenêtre Copier / Enregistrer. */
export function buildStandaloneExtractScript(): string {
  return `// ElasticMotion AE — Envoyer la sélection vers le Studio
// Sélectionne un ou plusieurs calques (Texte, Forme, Illustrator) puis
// Fichier > Scripts > Exécuter le fichier de script...
${CORE}
(function () {
  var r;
  try { r = __emExtract(); } catch (e) { r = { error: String(e) }; }
  if (r.error) { alert(r.error); return; }
  var data = __emToJSON(r);
  var win = new Window("dialog", "ElasticMotion AE — Envoyer vers le Studio");
  win.orientation = "column"; win.alignChildren = ["fill", "top"];
  win.add("statictext", undefined, r.layers.length + " calque(s) prêt(s). Copie le JSON puis colle-le dans le Studio (Importer depuis AE).");
  var box = win.add("edittext", [0, 0, 540, 200], data, { multiline: true, scrolling: true });
  var row = win.add("group"); row.alignment = "right";
  var copyBtn = row.add("button", undefined, "Copier");
  var saveBtn = row.add("button", undefined, "Enregistrer .json…");
  row.add("button", undefined, "Fermer", { name: "ok" });
  copyBtn.onClick = function () {
    try {
      var f = new File(Folder.temp.fsName + "/elasticmotion_clip.json"); f.encoding = "UTF-8";
      if (f.open("w")) { f.write(data); f.close(); }
      if ($.os.indexOf("Mac") !== -1) system.callSystem("/bin/cat \\"" + f.fsName + "\\" | /usr/bin/pbcopy");
      else system.callSystem("cmd /c clip < \\"" + f.fsName + "\\"");
      copyBtn.text = "Copié !";
    } catch (e) { box.active = true; alert("Sélectionne le texte puis Cmd+C."); }
  };
  saveBtn.onClick = function () {
    var f = File.saveDialog("Enregistrer pour ElasticMotion", "*.json");
    if (f) { f.encoding = "UTF-8"; f.open("w"); f.write(data); f.close(); }
  };
  win.show();
})();`;
}

/** Panneau AE (ScriptUI Panels) façon Physique Studio. */
export function buildAEPanelScript(): string {
  return `// ============================================================================
// ElasticMotion Studio — panneau After Effects
// À copier dans : Adobe After Effects 20xx/Scripts/ScriptUI Panels/
// puis Fenêtre > ElasticMotion_Studio.jsx
//  • « Envoyer la sélection au Studio » : texte, formes ou calques Illustrator,
//    avec leur position exacte dans la compo.
//  • Dans le Studio, « Envoyer dans AE » remet l'animation à la même place.
// Le Studio doit tourner (npm run dev) : ${STUDIO_URL}
// ============================================================================
${CORE}
(function (thisObj) {
  var URL = "${STUDIO_URL}";
  function canWrite() {
    try { return app.preferences.getPrefAsLong("Main Pref Section", "Pref_SCRIPTING_FILE_NETWORK_SECURITY") === 1; } catch (e) { return true; }
  }
  function openURL(u) {
    if ($.os.indexOf("Win") !== -1) system.callSystem("cmd /c start \\"\\" \\"" + u + "\\"");
    else system.callSystem("open \\"" + u + "\\"");
  }
  function inboxFile() {
    var d = new Folder(Folder.myDocuments.fsName + "/ElasticMotion");
    if (!d.exists) d.create();
    return new File(d.fsName + "/ae_selection.json");
  }
  var win = (thisObj instanceof Panel) ? thisObj : new Window("palette", "ElasticMotion Studio", undefined, { resizeable: true });
  win.orientation = "column"; win.alignChildren = ["fill", "top"]; win.spacing = 6; win.margins = 10;
  var title = win.add("statictext", undefined, "ElasticMotion Studio");
  try { title.graphics.font = ScriptUI.newFont(title.graphics.font.name, "BOLD", 13); } catch (e) {}
  var btnSend = win.add("button", undefined, "Envoyer la sélection au Studio");
  var btnOpen = win.add("button", undefined, "Ouvrir le Studio");
  var status = win.add("statictext", undefined, "Sélectionne un calque texte, de forme ou Illustrator.", { multiline: true });
  status.preferredSize = [240, 54];
  btnSend.onClick = function () {
    if (!canWrite()) { alert("Active d'abord : Préférences > Scripts et expressions >\\n« Autoriser les scripts à écrire des fichiers et à accéder au réseau »."); return; }
    var r;
    try { r = __emExtract(); } catch (e) { r = { error: String(e) }; }
    if (r.error) { status.text = r.error; alert(r.error); return; }
    var f = inboxFile(); f.encoding = "UTF-8";
    if (!f.open("w")) { alert("Impossible d'écrire : " + f.fsName); return; }
    f.write(__emToJSON(r)); f.close();
    status.text = r.layers.length + " calque(s) envoyé(s) depuis « " + r.comp.name + " ». Le Studio les charge tout seul.";
    openURL(URL + "/?ae=inbox");
  };
  btnOpen.onClick = function () { openURL(URL); };
  win.onResizing = win.onResize = function () { this.layout.resize(); };
  if (win instanceof Window) { win.center(); win.show(); } else win.layout.layout(true);
})(this);
`;
}
