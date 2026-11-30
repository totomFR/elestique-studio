/**
 * Export « vecteurs purs » vers After Effects.
 *
 * Chaque lettre / forme devient un calque de forme dont le TRACÉ est animé image par
 * image : position, étirement, rotation, courbure (haut + ventre), pincement… exactement
 * les déformations dessinées par le Studio. Pas d'effet Skew approximatif.
 *
 * Le texte tapé dans le Studio est converti en contours dans AE (Créer des formes à
 * partir du texte), puis recalé sur la boîte d'encre mesurée dans le navigateur.
 *
 * Coordonnées : la compo est affichée « contenue » sur la scène (voir compFit) ;
 * un point scène (x, y) devient (W/2 + x / k, H/2 + y / k) dans la compo.
 */
import { ElasticConfig, FONT_OPTIONS, RecordedFrame, Take } from '../types/elastic';
import { ElasticRenderer } from './renderer';
import { parseSvgToVectorItems } from './svgPathParser';
import { AELink, compFit } from './aeLink';

export interface AEVectorExportOptions {
  compName: string;
  compWidth: number;
  compHeight: number;
  fps: number;
  /** 'linked' = dans la compo AE d'origine (si elle existe encore), sinon nouvelle compo */
  target: 'linked' | 'new';
  link: AELink | null;
  hideOriginals: boolean;
  includeArtboardBg: boolean;
  useTrackMatte: boolean;
  /** taille actuelle de la scène (px écran) */
  stageW: number;
  stageH: number;
  /** true quand le script est lancé par le Studio (pas d'alerte de fin) */
  fromStudio: boolean;
}

/** Noms PostScript des polices du Studio (si installées dans le système, AE les utilise). */
const FONT_PS: Record<string, string> = {
  barlow: 'BarlowCondensed-ExtraBold',
  antonio: 'Antonio-Bold',
  oswald: 'Oswald-Bold',
  archivo: 'ArchivoBlack-Regular',
  bricolage: 'BricolageGrotesque-ExtraBold',
  fraunces: 'Fraunces-Bold',
};

const BASE_FONT = 140; // même taille de référence que le moteur de rendu

function hexToRgb(hex: string): [number, number, number] {
  const c = hex.replace('#', '').trim();
  const f = c.length === 3 ? c.split('').map((x) => x + x).join('') : c.padEnd(6, '0').slice(0, 6);
  const v = [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16) / 255);
  return v.map((x) => (Number.isFinite(x) ? Number(x.toFixed(4)) : 1)) as [number, number, number];
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

function trimmedFrames(take: Take): RecordedFrame[] {
  const f = take.frames.filter((x) => x.time >= take.trimStart - 1e-4 && x.time <= take.trimEnd + 1e-4);
  const src = f.length ? f : take.frames;
  const out: RecordedFrame[] = [];
  let last = -1;
  for (const fr of src) {
    const t = fr.time - src[0].time;
    if (t > last + 1e-4) {
      out.push(fr);
      last = t;
    }
  }
  return out;
}

/** Boîte d'encre d'un caractère, relative au centre de son sprite (police de référence). */
function measureInk(char: string, config: ElasticConfig, logicalH: number): [number, number, number, number] | null {
  const font = FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0];
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  ctx.font = `${font.weight} ${BASE_FONT}px ${font.family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const m = ctx.measureText(char);
  const dy = BASE_FONT * 0.04; // même décalage que getGlyphSprite
  const L = -m.actualBoundingBoxLeft;
  const R = m.actualBoundingBoxRight;
  const T = dy - m.actualBoundingBoxAscent;
  const B = dy + m.actualBoundingBoxDescent;
  if (!(R - L > 0.5 && B - T > 0.5) || Math.abs(T) > logicalH) return null;
  return [r2(L), r2(T), r2(R), r2(B)];
}

interface ColumnData {
  c: number; // centre de la colonne (unités de la forme)
  p: number[][]; // par image : [gx, gy, KX, KY, rot, bendTop, bendMid, pinch]
}

interface ItemData {
  name: string;
  h: number; // hauteur de référence (unités) pour les tranches haut → bas
  shapes: { v: number[][]; i: number[][]; o: number[][]; c: boolean }[];
  glyph?: { ch: string; ink: [number, number, number, number] };
  fill: [number, number, number] | null;
  stroke: [number, number, number] | null;
  sw: number;
  cols: ColumnData[];
}

export function buildAEVectorScript(take: Take, config: ElasticConfig, o: AEVectorExportOptions): string {
  const frames = trimmedFrames(take);
  if (!frames.length) return '// Aucune image enregistree dans cette prise.';

  const linked = o.target === 'linked' && o.link;
  const compW = linked ? o.link!.width : o.compWidth;
  const compH = linked ? o.link!.height : o.compHeight;
  const { k } = compFit(o.stageW, o.stageH, compW, compH);
  const s = 1 / k; // px compo par px scène
  const CX = compW / 2;
  const CY = compH / 2;
  const t0 = frames[0].time;
  const times = frames.map((f) => r4(f.time - t0));
  const duration = Math.max(1 / o.fps, times[times.length - 1] + 1 / o.fps);

  const renderer = new ElasticRenderer();
  const layoutsPerFrame = frames.map((f) => renderer.computeLayouts(config, f.box));
  const innerW = (f: RecordedFrame) => Math.max(24, f.box.width - config.paddingX * 2);
  const innerH = (f: RecordedFrame) => Math.max(24, f.box.height - config.paddingY * 2);

  /** paramètres d'une colonne pour une image, convertis en px compo */
  const col = (f: RecordedFrame, gi: number, kx: number, ky: number, baseH: number, pinch: boolean): number[] => {
    const g = f.glyphs[gi];
    const sX = g ? g.scaleX : 1;
    const sY = g ? g.scaleY : 1;
    const rot = g ? (g.rotDeg * Math.PI) / 180 : 0;
    const bendTop = g ? Math.tan((g.skewDeg * Math.PI) / 180) * (baseH * 0.35) : 0;
    const bendMid = g ? g.bendMidX : 0;
    return [
      r2(CX + (g ? g.x : f.box.x) * s),
      r2(CY + (g ? g.y : f.box.y) * s),
      r4(kx * sX * s),
      r4(ky * sY * s),
      r4(rot),
      r2(bendTop * s),
      r2(bendMid * s),
      pinch ? r4(Math.abs(bendMid) * 0.0012) : 0,
    ];
  };

  const items: ItemData[] = [];

  if (config.sourceMode === 'svg') {
    const parsed = parseSvgToVectorItems(config.svgMarkup);
    const shapesOf = (sh: (typeof parsed.items)[number]['shapes'], dx: number, dy: number) =>
      sh.map((x) => ({
        v: x.vertices.map(([a, b]) => [r2(a + dx), r2(b + dy)]),
        i: x.inTangents.map(([a, b]) => [r2(a), r2(b)]),
        o: x.outTangents.map(([a, b]) => [r2(a), r2(b)]),
        c: x.closed,
      }));
    if (parsed.items.length >= 2) {
      parsed.items.forEach((it, idx) => {
        items.push({
          name: it.name,
          h: it.vbHeight,
          shapes: shapesOf(it.shapes, 0, 0),
          fill: it.fill ? hexToRgb(it.fill) : null,
          stroke: it.stroke ? hexToRgb(it.stroke) : null,
          sw: r2(it.strokeWidth * (innerW(frames[0]) / parsed.vbW) * s),
          cols: [
            {
              c: 0,
              p: frames.map((f, fi) =>
                col(f, idx, innerW(f) / parsed.vbW, innerH(f) / parsed.vbH, layoutsPerFrame[fi].layouts[idx]?.baseHeight ?? innerH(f), true)
              ),
            },
          ],
        });
      });
    } else if (parsed.items.length === 1) {
      // Une seule forme : le Studio la plie en 5 colonnes ; on interpole entre elles (courbe lisse).
      const it = parsed.items[0];
      const n = 5;
      items.push({
        name: it.name,
        h: parsed.vbH,
        shapes: shapesOf(it.shapes, it.centerX * parsed.vbW, it.centerY * parsed.vbH),
        fill: it.fill ? hexToRgb(it.fill) : null,
        stroke: it.stroke ? hexToRgb(it.stroke) : null,
        sw: r2(it.strokeWidth * (innerW(frames[0]) / parsed.vbW) * s),
        cols: Array.from({ length: n }, (_, ci) => ({
          c: r2(-parsed.vbW / 2 + (parsed.vbW / n) * (ci + 0.5)),
          p: frames.map((f) => col(f, ci, innerW(f) / parsed.vbW, innerH(f) / parsed.vbH, innerH(f), false)),
        })),
      });
    }
  } else {
    const L0 = layoutsPerFrame[0];
    const chars = L0.layouts.map((l) => l.char);
    const textRgb = hexToRgb(config.textColor);
    chars.forEach((ch, idx) => {
      if (!ch.trim()) return;
      const sprite = L0.sprites[idx];
      if (!sprite) return;
      const ink = measureInk(ch, config, sprite.logicalHeight);
      if (!ink) return;
      items.push({
        name: ch,
        h: sprite.logicalHeight,
        shapes: [],
        glyph: { ch, ink },
        fill: textRgb,
        stroke: null,
        sw: 0,
        cols: [
          {
            c: 0,
            p: frames.map((f, fi) => {
              const L = layoutsPerFrame[fi];
              return col(f, idx, L.scaleToBoxX, L.scaleToBoxY, L.layouts[idx]?.baseHeight ?? innerH(f), true);
            }),
          },
        ],
      });
    });
  }

  const data = {
    compName: o.compName || 'ElasticMotion_Comp',
    compW,
    compH,
    fps: o.fps,
    duration: r4(duration),
    target: linked ? 'linked' : 'new',
    link: linked ? { compId: o.link!.compId, compName: o.link!.compName, layers: o.link!.layers } : null,
    hideOriginals: o.hideOriginals,
    bg: o.includeArtboardBg && config.artboardBg !== 'transparent' ? hexToRgb(config.artboardBg === 'light' ? '#ECECEC' : '#181B20') : null,
    font: FONT_PS[config.fontId] ?? FONT_PS.barlow,
    fromStudio: o.fromStudio,
    times,
    items,
    box: config.showBox
      ? {
          pos: frames.map((f) => [r2(CX + f.box.x * s), r2(CY + f.box.y * s)]),
          size: frames.map((f) => [r2(f.box.width * s), r2(f.box.height * s)]),
          radius: r2(config.borderRadius * s),
          fill: hexToRgb(config.boxColor),
          stroke: config.borderWidth > 0 ? hexToRgb(config.borderColor) : null,
          sw: r2(config.borderWidth * s),
          matte: o.useTrackMatte && config.clipToBox,
        }
      : null,
  };

  return `// ============================================================================
// ElasticMotion AE — animation en vecteurs purs (tracés animés image par image)
// Lancé par le Studio, ou : Fichier > Scripts > Exécuter le fichier de script...
// ============================================================================
${AE_RUNTIME.replace('__DATA__', () => JSON.stringify(data))}`;
}

/** Code ExtendScript (ES3) commun : reçoit D = données, construit les calques. */
const AE_RUNTIME = String.raw`(function () {
  var D = __DATA__;
  var warn = [], made = [], i, j, f;
  function mMul(a, b) { return [a[0]*b[0]+a[2]*b[1], a[1]*b[0]+a[3]*b[1], a[0]*b[2]+a[2]*b[3], a[1]*b[2]+a[3]*b[3], a[0]*b[4]+a[2]*b[5]+a[4], a[1]*b[4]+a[3]*b[5]+a[5]]; }
  function compose(p, rot, sc, an) {
    var r = (rot || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r), sx = sc[0] / 100, sy = sc[1] / 100;
    return mMul([c, s, -s, c, p[0], p[1]], [sx, 0, 0, sy, -an[0] * sx, -an[1] * sy]);
  }
  function groupMatrix(g) {
    var tf = g.property("ADBE Vector Transform Group");
    if (!tf) return [1, 0, 0, 1, 0, 0];
    try { return compose(tf.property("ADBE Vector Position").value, tf.property("ADBE Vector Rotation").value, tf.property("ADBE Vector Scale").value, tf.property("ADBE Vector Anchor").value); }
    catch (e) { return [1, 0, 0, 1, 0, 0]; }
  }
  function collect(contents, m, out) {
    for (var k = 1; k <= contents.numProperties; k++) {
      var p = contents.property(k);
      if (p.matchName === "ADBE Vector Group") collect(p.property("ADBE Vectors Group"), mMul(m, groupMatrix(p)), out);
      else if (p.matchName === "ADBE Vector Shape - Group") {
        var sh = p.property("ADBE Vector Shape").value, v = [], ii = [], oo = [], q;
        for (q = 0; q < sh.vertices.length; q++) {
          var x = sh.vertices[q][0], y = sh.vertices[q][1];
          v.push([m[0]*x + m[2]*y + m[4], m[1]*x + m[3]*y + m[5]]);
          var it = sh.inTangents[q] || [0, 0], ot = sh.outTangents[q] || [0, 0];
          ii.push([m[0]*it[0] + m[2]*it[1], m[1]*it[0] + m[3]*it[1]]);
          oo.push([m[0]*ot[0] + m[2]*ot[1], m[1]*ot[0] + m[3]*ot[1]]);
        }
        out.push({ v: v, i: ii, o: oo, c: sh.closed });
      }
    }
  }
  function cmdId(names, fallback) {
    for (var k = 0; k < names.length; k++) { try { var id = app.findMenuCommandId(names[k]); if (id) return id; } catch (e) {} }
    return fallback;
  }

  // ---- contours d'un caractère, recalés sur la boîte d'encre du Studio
  var TEXT_CMD = cmdId(["Create Shapes from Text", "Créer des formes à partir du texte", "Créer des formes à partir d'un texte"], 3781);
  function glyphShapes(comp, ch, ink) {
    var T = comp.layers.addText(ch), S = null, out = [];
    try {
      var tp = T.property("ADBE Text Properties").property("ADBE Text Document"), doc = tp.value;
      doc.fontSize = 140; try { doc.font = D.font; } catch (e) {}
      doc.applyFill = true; doc.fillColor = [1, 1, 1]; doc.applyStroke = false;
      tp.setValue(doc);
      for (var k = 1; k <= comp.numLayers; k++) comp.layer(k).selected = false;
      T.selected = true;
      var n0 = comp.numLayers;
      app.executeCommand(TEXT_CMD);
      if (comp.numLayers > n0) S = comp.layer(T.index - 1);
      if (S && S !== T && S instanceof ShapeLayer) collect(S.property("ADBE Root Vectors Group"), [1, 0, 0, 1, 0, 0], out);
    } catch (e) { warn.push("Lettre « " + ch + " » : " + e.toString()); }
    try { if (S && S !== T) S.remove(); } catch (e) {}
    try { T.remove(); } catch (e) {}
    if (!out.length) return out;
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, a, b, q;
    for (a = 0; a < out.length; a++) for (b = 0; b < out[a].v.length; b++) {
      q = out[a].v[b]; if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1];
    }
    var fx = (ink[2] - ink[0]) / Math.max(0.01, x1 - x0), fy = (ink[3] - ink[1]) / Math.max(0.01, y1 - y0);
    for (a = 0; a < out.length; a++) for (b = 0; b < out[a].v.length; b++) {
      out[a].v[b] = [ink[0] + (out[a].v[b][0] - x0) * fx, ink[1] + (out[a].v[b][1] - y0) * fy];
      out[a].i[b] = [out[a].i[b][0] * fx, out[a].i[b][1] * fy];
      out[a].o[b] = [out[a].o[b][0] * fx, out[a].o[b][1] * fy];
    }
    return out;
  }

  // ---- déformation identique au moteur du Studio (tranches haut → bas)
  function colPt(cl, fi, x, y, h) {
    var P = cl.p[fi], t = y / h + 0.5;
    if (t < 0) t = 0; else if (t > 1) t = 1;
    var bow = 4 * t * (1 - t), top = 0.5 - t;
    var lx = (x - cl.c) * P[2] * (1 + bow * P[7]) + top * P[5] + bow * P[6], ly = y * P[3];
    var c = Math.cos(P[4]), s = Math.sin(P[4]);
    return [P[0] + lx * c - ly * s, P[1] + lx * s + ly * c];
  }
  function deform(it, fi, x, y) {
    var C = it.cols, n = C.length;
    if (n === 1 || x <= C[0].c) return colPt(C[0], fi, x, y, it.h);
    if (x >= C[n - 1].c) return colPt(C[n - 1], fi, x, y, it.h);
    for (var k = 0; k < n - 1; k++) if (x < C[k + 1].c) {
      var w = (x - C[k].c) / (C[k + 1].c - C[k].c), a = colPt(C[k], fi, x, y, it.h), b = colPt(C[k + 1], fi, x, y, it.h);
      return [a[0] + (b[0] - a[0]) * w, a[1] + (b[1] - a[1]) * w];
    }
    return colPt(C[n - 1], fi, x, y, it.h);
  }
  function deformShape(it, sh, fi) {
    var S = new Shape(), v = [], ii = [], oo = [];
    for (var q = 0; q < sh.v.length; q++) {
      var x = sh.v[q][0], y = sh.v[q][1], p = deform(it, fi, x, y);
      var ti = sh.i[q] || [0, 0], to = sh.o[q] || [0, 0];
      var pi = (ti[0] || ti[1]) ? deform(it, fi, x + ti[0], y + ti[1]) : p;
      var po = (to[0] || to[1]) ? deform(it, fi, x + to[0], y + to[1]) : p;
      v.push(p); ii.push([pi[0] - p[0], pi[1] - p[1]]); oo.push([po[0] - p[0], po[1] - p[1]]);
    }
    S.vertices = v; S.inTangents = ii; S.outTangents = oo; S.closed = sh.c;
    return S;
  }

  function findLayer(comp, ref) {
    var L = null;
    if (ref.id) { try { L = comp.layerByID ? comp.layerByID(ref.id) : null; } catch (e) {} }
    if (!L && ref.id) { for (var k = 1; k <= comp.numLayers; k++) { try { if (comp.layer(k).id === ref.id) { L = comp.layer(k); break; } } catch (e) { break; } } }
    if (!L) { for (var k2 = 1; k2 <= comp.numLayers; k2++) if (comp.layer(k2).name === ref.name) { L = comp.layer(k2); break; } }
    return L;
  }

  app.beginUndoGroup("ElasticMotion : envoyer l'animation");
  try {
    var comp = null, linked = false;
    if (D.target === "linked" && D.link) {
      try { comp = app.project.itemByID(D.link.compId); } catch (e) {}
      if (!(comp instanceof CompItem)) { comp = null; for (i = 1; i <= app.project.numItems; i++) { var itm = app.project.item(i); if (itm instanceof CompItem && itm.name === D.link.compName) { comp = itm; break; } } }
      if (comp) linked = true; else warn.push("Compo « " + D.link.compName + " » introuvable : nouvelle compo créée.");
    }
    if (!comp) comp = app.project.items.addComp(D.compName, D.compW, D.compH, 1, D.duration, D.fps);
    comp.openInViewer();
    var T0 = linked ? comp.time : 0;
    var nT = D.times.length;

    // calques d'origine : on retient le plus haut pour insérer juste au-dessus
    var anchorLayer = null, originals = [];
    if (linked) {
      for (i = 0; i < D.link.layers.length; i++) {
        var o = findLayer(comp, D.link.layers[i]);
        if (o) { originals.push(o); if (!anchorLayer || o.index < anchorLayer.index) anchorLayer = o; }
      }
    }

    // formes : contours des lettres d'abord (crée/supprime des calques temporaires)
    for (i = 0; i < D.items.length; i++) {
      var it = D.items[i];
      if (it.glyph) { it.shapes = glyphShapes(comp, it.glyph.ch, it.glyph.ink); if (!it.shapes.length) warn.push("Contour introuvable pour « " + it.glyph.ch + " »."); }
    }

    var stack = []; // de haut en bas
    var matte = null;
    if (D.box && D.box.matte) {
      matte = comp.layers.addShape(); matte.name = "EM_Cadre_Masque";
      var mg = matte.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
      var mr = mg.addProperty("ADBE Vector Shape - Rect");
      mr.property("ADBE Vector Rect Roundness").setValue(D.box.radius);
      if (nT > 1) mr.property("ADBE Vector Rect Size").setValuesAtTimes(D.times, D.box.size); else mr.property("ADBE Vector Rect Size").setValue(D.box.size[0]);
      mg.addProperty("ADBE Vector Graphic - Fill");
      var mp = matte.property("ADBE Transform Group").property("ADBE Position");
      if (nT > 1) mp.setValuesAtTimes(D.times, D.box.pos); else mp.setValue(D.box.pos[0]);
      stack.push(matte);
    }

    var itemLayers = [];
    for (i = D.items.length - 1; i >= 0; i--) {   // le dernier dessiné est au-dessus
      var it2 = D.items[i];
      if (!it2.shapes || !it2.shapes.length) continue;
      var L = comp.layers.addShape();
      L.name = "EM_" + (i + 1) + "_" + it2.name;
      var grp = L.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group");
      grp.name = it2.name;
      var C = grp.property("ADBE Vectors Group");
      for (j = 0; j < it2.shapes.length; j++) {
        var pathProp = C.addProperty("ADBE Vector Shape - Group").property("ADBE Vector Shape");
        if (nT > 1) { var vals = []; for (f = 0; f < nT; f++) vals.push(deformShape(it2, it2.shapes[j], f)); pathProp.setValuesAtTimes(D.times, vals); }
        else pathProp.setValue(deformShape(it2, it2.shapes[j], 0));
      }
      if (it2.fill) C.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([it2.fill[0], it2.fill[1], it2.fill[2], 1]);
      if (it2.stroke && it2.sw > 0) {
        var st = C.addProperty("ADBE Vector Graphic - Stroke");
        st.property("ADBE Vector Stroke Color").setValue([it2.stroke[0], it2.stroke[1], it2.stroke[2], 1]);
        st.property("ADBE Vector Stroke Width").setValue(it2.sw);
      }
      // tracés en coordonnées compo : ancre = position = centre de départ (pratique pour retoucher)
      var c0 = [it2.cols[0].p[0][0], it2.cols[0].p[0][1]], tf = L.property("ADBE Transform Group");
      tf.property("ADBE Anchor Point").setValue(c0); tf.property("ADBE Position").setValue(c0);
      stack.push(L); itemLayers.push(L);
    }

    if (D.box) {
      var B = comp.layers.addShape(); B.name = "EM_Cadre";
      var bg2 = B.property("ADBE Root Vectors Group").addProperty("ADBE Vector Group").property("ADBE Vectors Group");
      var br = bg2.addProperty("ADBE Vector Shape - Rect");
      br.property("ADBE Vector Rect Roundness").setValue(D.box.radius);
      if (nT > 1) br.property("ADBE Vector Rect Size").setValuesAtTimes(D.times, D.box.size); else br.property("ADBE Vector Rect Size").setValue(D.box.size[0]);
      bg2.addProperty("ADBE Vector Graphic - Fill").property("ADBE Vector Fill Color").setValue([D.box.fill[0], D.box.fill[1], D.box.fill[2], 1]);
      if (D.box.stroke && D.box.sw > 0) {
        var bs = bg2.addProperty("ADBE Vector Graphic - Stroke");
        bs.property("ADBE Vector Stroke Color").setValue([D.box.stroke[0], D.box.stroke[1], D.box.stroke[2], 1]);
        bs.property("ADBE Vector Stroke Width").setValue(D.box.sw);
      }
      var bp = B.property("ADBE Transform Group").property("ADBE Position");
      if (nT > 1) bp.setValuesAtTimes(D.times, D.box.pos); else bp.setValue(D.box.pos[0]);
      stack.push(B);
    }

    if (!linked && D.bg) {
      var bgS = comp.layers.addSolid(D.bg, "EM_Fond", comp.width, comp.height, 1, comp.duration);
      stack.push(bgS);
    }

    // ordre : juste au-dessus des calques d'origine (ou en haut d'une nouvelle compo)
    if (anchorLayer) { for (i = 0; i < stack.length; i++) stack[i].moveBefore(anchorLayer); }
    else { for (i = stack.length - 1; i >= 0; i--) stack[i].moveToBeginning(); }

    if (matte) {
      var okM = false;
      for (i = 0; i < itemLayers.length; i++) {
        if (typeof itemLayers[i].setTrackMatte === "function") { itemLayers[i].setTrackMatte(matte, TrackMatteType.ALPHA); okM = true; }
      }
      if (!okM) { matte.remove(); matte = null; warn.push("Masque du cadre ignoré (After Effects 2023 ou plus récent requis)."); }
      else matte.enabled = false;
    }

    for (i = 0; i < stack.length; i++) {
      try { if (stack[i] && stack[i].startTime !== undefined && stack[i] !== bgS) stack[i].startTime = T0; } catch (e) {}
      made.push(stack[i]);
    }
    if (linked && D.hideOriginals) for (i = 0; i < originals.length; i++) originals[i].enabled = false;
    for (i = 1; i <= comp.numLayers; i++) comp.layer(i).selected = false;
    for (i = 0; i < itemLayers.length; i++) itemLayers[i].selected = true;
  } catch (e) {
    warn.push(e.toString() + (e.line ? " (ligne " + e.line + ")" : ""));
  } finally {
    app.endUndoGroup();
  }
  var msg = made.length + " calque(s) créé(s) dans « " + (comp ? comp.name : "?") + " »" + (warn.length ? "\n- " + warn.join("\n- ") : "");
  if (!D.fromStudio && warn.length) alert("ElasticMotion :\n" + msg);
  return msg;
})();`;
