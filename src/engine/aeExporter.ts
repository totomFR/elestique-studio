import {
  AEExportOptions,
  ElasticConfig,
  FONT_OPTIONS,
  RecordedFrame,
  Take,
} from '../types/elastic';
import { parseSvgToVectorItems } from './svgPathParser';

function hexToNormalizedRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? Number(r.toFixed(4)) : 1,
    Number.isFinite(g) ? Number(g.toFixed(4)) : 1,
    Number.isFinite(b) ? Number(b.toFixed(4)) : 1,
  ];
}

function getTrimmedFrames(take: Take): RecordedFrame[] {
  if (!take.frames.length) return [];
  const filtered = take.frames.filter(
    (f) => f.time >= take.trimStart - 0.0001 && f.time <= take.trimEnd + 0.0001
  );
  return filtered.length > 0 ? filtered : take.frames;
}

function escapeJsxString(str: string): string {
  return str
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '')
    .replace(/\n/g, '\\r');
}

/**
 * Generates an ES3-compatible Adobe After Effects ExtendScript (.jsx) file
 * that creates a Comp, animated Box Shape Layer, optional Track Matte,
 * and per-character Text Layers with baked Transform keyframes & Skew.
 */
export function generateExtendScript(
  take: Take,
  config: ElasticConfig,
  options: AEExportOptions
): string {
  const frames = getTrimmedFrames(take);
  if (frames.length === 0) {
    return '// Aucune image enregistree dans cette prise.';
  }

  const t0 = frames[0].time;
  const duration = Math.max(
    1 / options.fps,
    frames[frames.length - 1].time - t0 + 1 / options.fps
  );
  const compCx = options.compWidth / 2;
  const compCy = options.compHeight / 2;

  // Filter to strictly increasing timestamps so AE setValuesAtTimes never errors
  const rawFrames = frames;
  const cleanFrames: RecordedFrame[] = [];
  let lastT = -1;
  for (let i = 0; i < rawFrames.length; i++) {
    const t = Number((rawFrames[i].time - t0).toFixed(4));
    if (t > lastT + 0.0001) {
      cleanFrames.push(rawFrames[i]);
      lastT = t;
    }
  }
  if (cleanFrames.length === 0) cleanFrames.push(rawFrames[0]);

  const times = cleanFrames.map((f) => Number((f.time - t0).toFixed(4)));
  const boxPositions = cleanFrames.map((f) => [
    Number((compCx + f.box.x).toFixed(2)),
    Number((compCy + f.box.y).toFixed(2)),
  ]);
  const boxSizes = cleanFrames.map((f) => [
    Number(f.box.width.toFixed(2)),
    Number(f.box.height.toFixed(2)),
  ]);

  const parsedSvg =
    config.sourceMode === 'svg'
      ? parseSvgToVectorItems(config.svgMarkup)
      : null;

  const isMultiShapeSvg =
    config.sourceMode === 'svg' && parsedSvg && parsedSvg.items.length >= 2;
  const isSingleShapeSvg =
    config.sourceMode === 'svg' && parsedSvg && parsedSvg.items.length === 1;

  const chars =
    config.sourceMode === 'text'
      ? Array.from(config.text.length > 0 ? config.text : 'ELASTIC')
      : parsedSvg && parsedSvg.items.length > 0
      ? parsedSvg.items.map((it) => it.name)
      : ['SVG_Element'];

  const fontInfo =
    FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0];
  const boxRgb = hexToNormalizedRgb(config.boxColor);
  const borderRgb = hexToNormalizedRgb(config.borderColor);
  const textRgb = hexToNormalizedRgb(config.textColor);
  const bgRgb = hexToNormalizedRgb(
    config.artboardBg === 'light' ? '#ECECEC' : '#181B20'
  );
  const initialInnerW = Math.max(
    24,
    cleanFrames[0].box.width - config.paddingX * 2
  );
  const initialInnerH = Math.max(
    24,
    cleanFrames[0].box.height - config.paddingY * 2
  );
  const aeFontSize = Math.max(16, Math.round(initialInnerH * 1.18));

  // Build per-glyph / per-shape keyframe arrays (skip whitespace characters for text)
  const glyphData = chars
    .map((ch, idx) => ({ ch, idx }))
    .filter((item) =>
      config.sourceMode === 'text' ? item.ch.trim().length > 0 : true
    )
    .map(({ ch, idx }) => {
      const posArr: [number, number][] = [];
      const scaleArr: [number, number][] = [];
      const rotArr: number[] = [];
      const skewArr: number[] = [];

      const svgItem =
        config.sourceMode === 'svg' && parsedSvg ? parsedSvg.items[idx] : null;

      // Scale factor from SVG viewBox space into initial box pixels
      const svgToBoxX =
        svgItem && svgItem.vbWidth > 0
          ? (svgItem.widthFrac * initialInnerW) / svgItem.vbWidth
          : 1;
      const svgToBoxY =
        svgItem && svgItem.vbHeight > 0
          ? (svgItem.heightFrac * initialInnerH) / svgItem.vbHeight
          : 1;

      for (let fIdx = 0; fIdx < cleanFrames.length; fIdx++) {
        const frame = cleanFrames[fIdx];

        if (isSingleShapeSvg && frame.glyphs.length > 0 && svgItem) {
          // Average the 5 slice transforms for a single-path Shape Layer
          let sumSx = 0;
          let sumSy = 0;
          let sumRot = 0;
          let sumSkew = 0;
          let sumY = 0;
          for (let k = 0; k < frame.glyphs.length; k++) {
            sumSx += frame.glyphs[k].scaleX;
            sumSy += frame.glyphs[k].scaleY;
            sumRot += frame.glyphs[k].rotDeg;
            sumSkew += frame.glyphs[k].skewDeg;
            sumY += frame.glyphs[k].y;
          }
          const n = frame.glyphs.length;
          posArr.push([
            Number((compCx + frame.box.x + svgItem.centerX * Math.max(24, frame.box.width - config.paddingX * 2)).toFixed(2)),
            Number((compCy + sumY / n).toFixed(2)),
          ]);
          scaleArr.push([
            Number(((sumSx / n) * 100).toFixed(2)),
            Number(((sumSy / n) * 100).toFixed(2)),
          ]);
          rotArr.push(Number((sumRot / n).toFixed(2)));
          skewArr.push(Number((sumSkew / n).toFixed(2)));
        } else {
          const g = frame.glyphs[idx];
          if (g) {
            posArr.push([
              Number((compCx + g.x).toFixed(2)),
              Number((compCy + g.y).toFixed(2)),
            ]);
            scaleArr.push([
              Number((g.scaleX * 100).toFixed(2)),
              Number((g.scaleY * 100).toFixed(2)),
            ]);
            rotArr.push(Number(g.rotDeg.toFixed(2)));
            skewArr.push(Number(g.skewDeg.toFixed(2)));
          } else {
            posArr.push([
              Number((compCx + frame.box.x).toFixed(2)),
              Number((compCy + frame.box.y).toFixed(2)),
            ]);
            scaleArr.push([100, 100]);
            rotArr.push(0);
            skewArr.push(0);
          }
        }
      }

      const scaledShapes = svgItem
        ? svgItem.shapes.map((s) => ({
            vertices: s.vertices.map(([vx, vy]) => [
              Number((vx * svgToBoxX).toFixed(2)),
              Number((vy * svgToBoxY).toFixed(2)),
            ]),
            inTangents: s.inTangents.map(([ix, iy]) => [
              Number((ix * svgToBoxX).toFixed(2)),
              Number((iy * svgToBoxY).toFixed(2)),
            ]),
            outTangents: s.outTangents.map(([ox, oy]) => [
              Number((ox * svgToBoxX).toFixed(2)),
              Number((oy * svgToBoxY).toFixed(2)),
            ]),
            closed: s.closed,
          }))
        : [];

      return {
        char: ch,
        isVector: Boolean(svgItem && scaledShapes.length > 0),
        fillRgb: svgItem?.fill ? hexToNormalizedRgb(svgItem.fill) : textRgb,
        hasFill: svgItem ? svgItem.fill !== null : true,
        strokeRgb: svgItem?.stroke ? hexToNormalizedRgb(svgItem.stroke) : null,
        strokeWidth: svgItem ? svgItem.strokeWidth : 0,
        shapes: scaledShapes,
        positions: posArr,
        scales: scaleArr,
        rotations: rotArr,
        skews: skewArr,
      };
    });

  const lines: string[] = [
    '// ============================================================================',
    '// ElasticMotion AE — Script ExtendScript genere automatiquement',
    '// Dans After Effects : Fichier > Scripts > Executer le fichier de script...',
    '// Compatible Adobe After Effects CC / 2020-2026 (ExtendScript ES3)',
    '// ============================================================================',
    '',
    '(function () {',
    '  app.beginUndoGroup("Importer ElasticMotion AE");',
    '  try {',
    `    var compW = ${Math.round(options.compWidth)};`,
    `    var compH = ${Math.round(options.compHeight)};`,
    `    var compFps = ${options.fps};`,
    `    var compDuration = ${duration.toFixed(4)};`,
    `    var compName = "${escapeJsxString(options.compName || 'ElasticMotion_Comp')}";`,
    '',
    '    var comp = app.project.items.addComp(compName, compW, compH, 1.0, compDuration, compFps);',
    '    comp.openInViewer();',
    '',
  ];

  if (options.includeArtboardBg && config.artboardBg !== 'transparent') {
    lines.push(
      `    var bgSolid = comp.layers.addSolid([${bgRgb.join(', ')}], "Artboard_BG", compW, compH, 1.0, compDuration);`,
      ''
    );
  }

  // Time array
  lines.push(
    `    var times = ${JSON.stringify(times)};`,
    `    var boxPositions = ${JSON.stringify(boxPositions)};`,
    `    var boxSizes = ${JSON.stringify(boxSizes)};`,
    '',
    '    function createBoxShapeLayer(layerName, withFill, withStroke) {',
    '      var shapeLayer = comp.layers.addShape();',
    '      shapeLayer.name = layerName;',
    '      var rootGroup = shapeLayer.property("ADBE Root Vectors Group");',
    '      var rectGroup = rootGroup.addProperty("ADBE Vector Group");',
    '      rectGroup.name = "Box";',
    '      var contents = rectGroup.property("ADBE Vectors Group");',
    '      var rectPath = contents.addProperty("ADBE Vector Shape - Rect");',
    '      var sizeProp = rectPath.property("ADBE Vector Rect Size");',
    `      var roundProp = rectPath.property("ADBE Vector Rect Roundness");`,
    `      roundProp.setValue(${config.borderRadius});`,
    '      sizeProp.setValuesAtTimes(times, boxSizes);',
    '      if (withFill) {',
    '        var fill = contents.addProperty("ADBE Vector Graphic - Fill");',
    `        fill.property("ADBE Vector Fill Color").setValue([${boxRgb.join(', ')}, 1]);`,
    '      }',
    '      if (withStroke && ' + (config.borderWidth > 0 ? 'true' : 'false') + ') {',
    '        var stroke = contents.addProperty("ADBE Vector Graphic - Stroke");',
    `        stroke.property("ADBE Vector Stroke Color").setValue([${borderRgb.join(', ')}, 1]);`,
    `        stroke.property("ADBE Vector Stroke Width").setValue(${config.borderWidth});`,
    '      }',
    '      shapeLayer.property("ADBE Transform Group").property("ADBE Position").setValuesAtTimes(times, boxPositions);',
    '      return shapeLayer;',
    '    }',
    '',
    (config.showBox
      ? '    var boxLayer = createBoxShapeLayer("Elastic_Box_Frame", true, true);'
      : ''),
    ''
  );

  if (options.includeControlNull) {
    lines.push(
      '    var ctrlNull = comp.layers.addNull(compDuration);',
      '    ctrlNull.name = "Elastic_Controls";',
      '    var fxGroup = ctrlNull.property("ADBE Effect Parade");',
      '    var ampSlider = fxGroup.addProperty("ADBE Slider Control");',
      '    ampSlider.name = "Amplitude_Elastique";',
      '    ampSlider.property("ADBE Slider Control-0001").setValue(100);',
      ''
    );
  }

  // Create each character or native Shape Layer
  lines.push(
    `    var glyphItems = ${JSON.stringify(glyphData)};`,
    '    for (var i = 0; i < glyphItems.length; i++) {',
    '      var g = glyphItems[i];',
    '      var targetLayer;',
    '      if (g.isVector) {',
    '        var vecLayer = comp.layers.addShape();',
    '        vecLayer.name = "Vector_" + (i + 1) + "_" + g.char;',
    '        var vRoot = vecLayer.property("ADBE Root Vectors Group");',
    '        var vGrp = vRoot.addProperty("ADBE Vector Group");',
    '        vGrp.name = g.char;',
    '        var vContents = vGrp.property("ADBE Vectors Group");',
    '        for (var sIdx = 0; sIdx < g.shapes.length; sIdx++) {',
    '          var shData = g.shapes[sIdx];',
    '          var pathGrp = vContents.addProperty("ADBE Vector Shape - Group");',
    '          var aeShape = new Shape();',
    '          aeShape.vertices = shData.vertices;',
    '          aeShape.inTangents = shData.inTangents;',
    '          aeShape.outTangents = shData.outTangents;',
    '          aeShape.closed = shData.closed;',
    '          pathGrp.property("ADBE Vector Shape").setValue(aeShape);',
    '        }',
    '        if (g.hasFill) {',
    '          var vFill = vContents.addProperty("ADBE Vector Graphic - Fill");',
    '          vFill.property("ADBE Vector Fill Color").setValue([g.fillRgb[0], g.fillRgb[1], g.fillRgb[2], 1]);',
    '        }',
    '        if (g.strokeRgb && g.strokeWidth > 0) {',
    '          var vStroke = vContents.addProperty("ADBE Vector Graphic - Stroke");',
    '          vStroke.property("ADBE Vector Stroke Color").setValue([g.strokeRgb[0], g.strokeRgb[1], g.strokeRgb[2], 1]);',
    '          vStroke.property("ADBE Vector Stroke Width").setValue(g.strokeWidth);',
    '        }',
    '        targetLayer = vecLayer;',
    '      } else {',
    '        var txtLayer = comp.layers.addText(g.char);',
    '        txtLayer.name = "Glyph_" + (i + 1) + "_" + g.char;',
    '        var textProp = txtLayer.property("ADBE Text Properties").property("ADBE Text Document");',
    '        var textDoc = textProp.value;',
    `        textDoc.fontSize = ${aeFontSize};`,
    `        textDoc.fillColor = [${textRgb.join(', ')}];`,
    '        textDoc.justification = ParagraphJustification.CENTER_JUSTIFY;',
    '        try {',
    `          textDoc.font = "${escapeJsxString(fontInfo.label.replace(/\s+/g, ''))}";`,
    '        } catch (fontErr) {}',
    '        textProp.setValue(textDoc);',
    '        var bounds = txtLayer.sourceRectAtTime(0, false);',
    '        var anchorX = bounds.left + bounds.width / 2;',
    '        var anchorY = bounds.top + bounds.height / 2;',
    '        txtLayer.property("ADBE Transform Group").property("ADBE Anchor Point").setValue([anchorX, anchorY]);',
    '        targetLayer = txtLayer;',
    '      }',
    '',
    '      var tf = targetLayer.property("ADBE Transform Group");',
    '      tf.property("ADBE Position").setValuesAtTimes(times, g.positions);',
    '      tf.property("ADBE Scale").setValuesAtTimes(times, g.scales);',
    '      tf.property("ADBE Rotate Z").setValuesAtTimes(times, g.rotations);',
    ''
  );

  if (options.includeSkewEffect) {
    lines.push(
      '      // Effet Transformation natif AE pour le cisaillement elastique (Skew)',
      '      try {',
      '        var effParade = targetLayer.property("ADBE Effect Parade");',
      '        var geom = effParade.addProperty("ADBE Geometry2");',
      '        if (geom) {',
      '          geom.name = "Elastic_Skew";',
      '          var skewProp = geom.property("ADBE Geometry2-0006");',
      '          if (skewProp) {',
      '            skewProp.setValuesAtTimes(times, g.skews);',
      '          }',
      '        }',
      '      } catch (effErr) {}',
      ''
    );
  }

  if (config.showBox && options.useTrackMatte && config.clipToBox) {
    lines.push(
      '      // Masque Alpha dedie pour decouper les calques au cadre',
      '      var matteLayer = createBoxShapeLayer("Matte_" + (i + 1), true, false);',
      '      matteLayer.enabled = false;',
      '      matteLayer.moveBefore(targetLayer);',
      '      if (typeof targetLayer.setTrackMatte === "function") {',
      '        targetLayer.setTrackMatte(matteLayer, TrackMatteType.ALPHA);',
      '      } else {',
      '        targetLayer.trackMatteType = TrackMatteType.ALPHA;',
      '      }',
      ''
    );
  }

  lines.push(
    '    }',
    '',
    (config.showBox ? '    boxLayer.moveToEnd();' : ''),
    (options.includeArtboardBg && config.artboardBg !== 'transparent'
      ? '    bgSolid.moveToEnd();\n    bgSolid.locked = true;'
      : ''),
    '  } catch (e) {',
    '    alert("Erreur ElasticMotion AE : " + e.toString());',
    '  } finally {',
    '    app.endUndoGroup();',
    '  }',
    '})();'
  );

  return lines.filter((l) => l !== undefined).join('\n');
}

/**
 * Generates clipboard-ready "Adobe After Effects 8.0 Keyframe Data"
 * so the user can directly Cmd/Ctrl+V keyframes onto any AE layer.
 */
export function generateAEKeyframeData(
  take: Take,
  options: { compWidth: number; compHeight: number; fps: number },
  target: 'box' | number
): string {
  const frames = getTrimmedFrames(take);
  if (frames.length === 0) return '';

  const t0 = frames[0].time;
  const cx = options.compWidth / 2;
  const cy = options.compHeight / 2;

  const lines: string[] = [
    'Adobe After Effects 8.0 Keyframe Data',
    '',
    `\tUnits Per Second\t${options.fps}`,
    `\tSource Width\t${Math.round(options.compWidth)}`,
    `\tSource Height\t${Math.round(options.compHeight)}`,
    '\tSource Pixel Aspect Ratio\t1',
    '\tComp Pixel Aspect Ratio\t1',
    '',
  ];

  // Position block
  lines.push('Transform\tPosition');
  lines.push('\tFrame\tX pixels\tY pixels\tZ pixels');
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const frameNum = Math.round((f.time - t0) * options.fps);
    const px =
      target === 'box'
        ? cx + f.box.x
        : cx + (f.glyphs[target]?.x ?? f.box.x);
    const py =
      target === 'box'
        ? cy + f.box.y
        : cy + (f.glyphs[target]?.y ?? f.box.y);
    lines.push(`\t${frameNum}\t${px.toFixed(2)}\t${py.toFixed(2)}\t0`);
  }
  lines.push('');

  // Scale block
  lines.push('Transform\tScale');
  lines.push('\tFrame\tX percent\tY percent\tZ percent');
  const baseW = Math.max(1, frames[0].box.width);
  const baseH = Math.max(1, frames[0].box.height);

  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const frameNum = Math.round((f.time - t0) * options.fps);
    const sx =
      target === 'box'
        ? (f.box.width / baseW) * 100
        : (f.glyphs[target]?.scaleX ?? 1) * 100;
    const sy =
      target === 'box'
        ? (f.box.height / baseH) * 100
        : (f.glyphs[target]?.scaleY ?? 1) * 100;
    lines.push(`\t${frameNum}\t${sx.toFixed(2)}\t${sy.toFixed(2)}\t100`);
  }
  lines.push('');
  lines.push('End of Keyframe Data');

  return lines.join('\n');
}

export function generateMotionJSON(take: Take, config: ElasticConfig): string {
  const frames = getTrimmedFrames(take);
  return JSON.stringify(
    {
      generator: 'ElasticMotion AE',
      takeName: take.name,
      fps: take.fps,
      duration: Number((take.trimEnd - take.trimStart).toFixed(4)),
      config: {
        sourceMode: config.sourceMode,
        text: config.text,
        fontId: config.fontId,
        textColor: config.textColor,
        boxColor: config.boxColor,
        borderColor: config.borderColor,
        borderWidth: config.borderWidth,
        borderRadius: config.borderRadius,
        clipToBox: config.clipToBox,
      },
      frames,
    },
    null,
    2
  );
}
