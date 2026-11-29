export interface AEBezierShape {
  vertices: [number, number][];
  inTangents: [number, number][];
  outTangents: [number, number][];
  closed: boolean;
}

export interface ParsedVectorItem {
  id: string;
  name: string;
  markup: string; // standalone <svg> for this item
  centerX: number; // normalized -0.5 .. +0.5 inside overall viewBox
  centerY: number; // normalized -0.5 .. +0.5 inside overall viewBox
  widthFrac: number; // fraction of viewBox width
  heightFrac: number; // fraction of viewBox height
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;
  shapes: AEBezierShape[]; // paths centered around (0,0) in viewBox scale
  vbWidth: number;
  vbHeight: number;
}

function rgbCssToHex(color: string | null | undefined): string | null {
  if (!color) return null;
  const c = color.trim();
  if (!c || c === 'none' || c === 'transparent') return null;
  if (c.startsWith('#')) {
    if (c.length === 4) {
      return (
        '#' +
        c[1] +
        c[1] +
        c[2] +
        c[2] +
        c[3] +
        c[3]
      ).toUpperCase();
    }
    return c.slice(0, 7).toUpperCase();
  }
  const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    const r = Number(m[1]).toString(16).padStart(2, '0');
    const g = Number(m[2]).toString(16).padStart(2, '0');
    const b = Number(m[3]).toString(16).padStart(2, '0');
    return `#${r}${g}${b}`.toUpperCase();
  }
  return '#A6F4FF';
}

type CssClassProps = Record<string, string>;

function extractSvgStyleMap(svgEl: Element): Map<string, CssClassProps> {
  const map = new Map<string, CssClassProps>();
  const styles = Array.from(svgEl.querySelectorAll('style'));
  for (const st of styles) {
    const css = st.textContent || '';
    const ruleRe = /\.([a-zA-Z0-9_-]+)\s*\{([^}]*)\}/g;
    let m: RegExpExecArray | null;
    while ((m = ruleRe.exec(css)) !== null) {
      const clsName = m[1];
      const body = m[2];
      const props: CssClassProps = map.get(clsName) ?? {};
      for (const decl of body.split(';')) {
        const idx = decl.indexOf(':');
        if (idx === -1) continue;
        const prop = decl.slice(0, idx).trim().toLowerCase();
        const val = decl.slice(idx + 1).trim();
        if (prop && val) props[prop] = val;
      }
      map.set(clsName, props);
    }
  }
  return map;
}

function getAttrInherited(
  el: Element,
  attr: string,
  styleMap?: Map<string, CssClassProps>
): string | null {
  let cur: Element | null = el;
  while (cur) {
    const val = cur.getAttribute(attr);
    if (val !== null) return val;
    const style = cur.getAttribute('style');
    if (style) {
      const re = new RegExp(`(?:^|;)\\s*${attr}\\s*:\\s*([^;]+)`, 'i');
      const m = style.match(re);
      if (m) return m[1].trim();
    }
    if (styleMap && styleMap.size > 0) {
      const clsAttr = cur.getAttribute('class');
      if (clsAttr) {
        for (const cls of clsAttr.split(/\s+/)) {
          const rules = styleMap.get(cls.trim());
          if (rules && rules[attr.toLowerCase()] !== undefined) {
            return rules[attr.toLowerCase()];
          }
        }
      }
    }
    cur = cur.parentElement;
  }
  return null;
}

/**
 * Parse SVG path `d` string into one or more AEBezierShape contours.
 * Supports M/m, L/l, H/h, V/v, C/c, S/s, Q/q, T/t, A/a (line/cubic approx), Z/z.
 */
export function parseSvgPathD(d: string): AEBezierShape[] {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return [];

  const shapes: AEBezierShape[] = [];
  let idx = 0;
  let cmd = '';
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let lastCpx = 0;
  let lastCpy = 0;
  let lastCmd = '';

  let vertices: [number, number][] = [];
  let inT: [number, number][] = [];
  let outT: [number, number][] = [];
  let closed = false;

  const flushContour = () => {
    if (vertices.length >= 2) {
      // If closed and last vertex duplicates first vertex, merge out/in tangents cleanly
      if (closed && vertices.length > 2) {
        const first = vertices[0];
        const last = vertices[vertices.length - 1];
        if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) {
          inT[0] = inT[inT.length - 1];
          vertices.pop();
          inT.pop();
          outT.pop();
        }
      }
      shapes.push({
        vertices,
        inTangents: inT,
        outTangents: outT,
        closed,
      });
    }
    vertices = [];
    inT = [];
    outT = [];
    closed = false;
  };

  const nextNum = (): number => {
    const val = parseFloat(tokens[idx++]);
    return Number.isFinite(val) ? val : 0;
  };

  const isCmd = (tok: string) => /^[a-zA-Z]$/.test(tok);

  const pushPoint = (x: number, y: number) => {
    vertices.push([x, y]);
    inT.push([0, 0]);
    outT.push([0, 0]);
    cx = x;
    cy = y;
  };

  while (idx < tokens.length) {
    if (isCmd(tokens[idx])) {
      cmd = tokens[idx++];
    }

    if (cmd === 'M' || cmd === 'm') {
      const rel = cmd === 'm';
      flushContour();
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();
      pushPoint(x, y);
      sx = x;
      sy = y;
      lastCmd = cmd;
      // Subsequent coordinate pairs are treated as L/l
      cmd = rel ? 'l' : 'L';
    } else if (cmd === 'L' || cmd === 'l') {
      const rel = cmd === 'l';
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();
      pushPoint(x, y);
      lastCmd = cmd;
    } else if (cmd === 'H' || cmd === 'h') {
      const rel = cmd === 'h';
      const x = (rel ? cx : 0) + nextNum();
      pushPoint(x, cy);
      lastCmd = cmd;
    } else if (cmd === 'V' || cmd === 'v') {
      const rel = cmd === 'v';
      const y = (rel ? cy : 0) + nextNum();
      pushPoint(cx, y);
      lastCmd = cmd;
    } else if (cmd === 'C' || cmd === 'c') {
      const rel = cmd === 'c';
      const x1 = (rel ? cx : 0) + nextNum();
      const y1 = (rel ? cy : 0) + nextNum();
      const x2 = (rel ? cx : 0) + nextNum();
      const y2 = (rel ? cy : 0) + nextNum();
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();

      if (vertices.length === 0) pushPoint(cx, cy);
      const prevIdx = vertices.length - 1;
      outT[prevIdx] = [x1 - cx, y1 - cy];
      vertices.push([x, y]);
      inT.push([x2 - x, y2 - y]);
      outT.push([0, 0]);

      lastCpx = x2;
      lastCpy = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'S' || cmd === 's') {
      const rel = cmd === 's';
      const x1 =
        lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's'
          ? 2 * cx - lastCpx
          : cx;
      const y1 =
        lastCmd === 'C' || lastCmd === 'c' || lastCmd === 'S' || lastCmd === 's'
          ? 2 * cy - lastCpy
          : cy;
      const x2 = (rel ? cx : 0) + nextNum();
      const y2 = (rel ? cy : 0) + nextNum();
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();

      if (vertices.length === 0) pushPoint(cx, cy);
      const prevIdx = vertices.length - 1;
      outT[prevIdx] = [x1 - cx, y1 - cy];
      vertices.push([x, y]);
      inT.push([x2 - x, y2 - y]);
      outT.push([0, 0]);

      lastCpx = x2;
      lastCpy = y2;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'Q' || cmd === 'q') {
      const rel = cmd === 'q';
      const qx = (rel ? cx : 0) + nextNum();
      const qy = (rel ? cy : 0) + nextNum();
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();

      // Convert quadratic to cubic Bezier tangents
      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);

      if (vertices.length === 0) pushPoint(cx, cy);
      outT[vertices.length - 1] = [c1x - cx, c1y - cy];
      vertices.push([x, y]);
      inT.push([c2x - x, c2y - y]);
      outT.push([0, 0]);

      lastCpx = qx;
      lastCpy = qy;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'T' || cmd === 't') {
      const rel = cmd === 't';
      const qx =
        lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't'
          ? 2 * cx - lastCpx
          : cx;
      const qy =
        lastCmd === 'Q' || lastCmd === 'q' || lastCmd === 'T' || lastCmd === 't'
          ? 2 * cy - lastCpy
          : cy;
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();

      const c1x = cx + (2 / 3) * (qx - cx);
      const c1y = cy + (2 / 3) * (qy - cy);
      const c2x = x + (2 / 3) * (qx - x);
      const c2y = y + (2 / 3) * (qy - y);

      if (vertices.length === 0) pushPoint(cx, cy);
      outT[vertices.length - 1] = [c1x - cx, c1y - cy];
      vertices.push([x, y]);
      inT.push([c2x - x, c2y - y]);
      outT.push([0, 0]);

      lastCpx = qx;
      lastCpy = qy;
      cx = x;
      cy = y;
      lastCmd = cmd;
    } else if (cmd === 'A' || cmd === 'a') {
      const rel = cmd === 'a';
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      nextNum();
      const x = (rel ? cx : 0) + nextNum();
      const y = (rel ? cy : 0) + nextNum();
      pushPoint(x, y);
      lastCmd = cmd;
    } else if (cmd === 'Z' || cmd === 'z') {
      closed = true;
      cx = sx;
      cy = sy;
      lastCmd = cmd;
    } else {
      idx++;
    }
  }

  flushContour();
  return shapes;
}

function rectToBezier(x: number, y: number, w: number, h: number): AEBezierShape {
  return {
    vertices: [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ],
    inTangents: [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    outTangents: [
      [0, 0],
      [0, 0],
      [0, 0],
      [0, 0],
    ],
    closed: true,
  };
}

function ellipseToBezier(cx: number, cy: number, rx: number, ry: number): AEBezierShape {
  const k = 0.5522847498;
  const kx = rx * k;
  const ky = ry * k;
  return {
    vertices: [
      [cx, cy - ry],
      [cx + rx, cy],
      [cx, cy + ry],
      [cx - rx, cy],
    ],
    inTangents: [
      [-kx, 0],
      [0, -ky],
      [kx, 0],
      [0, ky],
    ],
    outTangents: [
      [kx, 0],
      [0, ky],
      [-kx, 0],
      [0, -ky],
    ],
    closed: true,
  };
}

function pointsToBezier(pointsAttr: string, closed: boolean): AEBezierShape[] {
  const nums = pointsAttr.match(/[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
  if (!nums || nums.length < 4) return [];
  const vertices: [number, number][] = [];
  const inTangents: [number, number][] = [];
  const outTangents: [number, number][] = [];
  for (let i = 0; i + 1 < nums.length; i += 2) {
    vertices.push([parseFloat(nums[i]), parseFloat(nums[i + 1])]);
    inTangents.push([0, 0]);
    outTangents.push([0, 0]);
  }
  return [{ vertices, inTangents, outTangents, closed }];
}

function computeShapesBounds(shapes: AEBezierShape[]): {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
} {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of shapes) {
    for (let i = 0; i < s.vertices.length; i++) {
      const [vx, vy] = s.vertices[i];
      const [ix, iy] = s.inTangents[i] ?? [0, 0];
      const [ox, oy] = s.outTangents[i] ?? [0, 0];
      minX = Math.min(minX, vx, vx + ix * 0.5, vx + ox * 0.5);
      maxX = Math.max(maxX, vx, vx + ix * 0.5, vx + ox * 0.5);
      minY = Math.min(minY, vy, vy + iy * 0.5, vy + oy * 0.5);
      maxY = Math.max(maxY, vy, vy + iy * 0.5, vy + oy * 0.5);
    }
  }

  if (!Number.isFinite(minX)) {
    return { minX: 0, minY: 0, maxX: 100, maxY: 100 };
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Parse an SVG string into normalized vector items for elastic multi-body physics
 * AND native After Effects Shape Layer reconstruction.
 */
export function parseSvgToVectorItems(svgMarkup: string): {
  vbX: number;
  vbY: number;
  vbW: number;
  vbH: number;
  items: ParsedVectorItem[];
} {
  const trimmed = svgMarkup.trim();
  if (!trimmed || typeof DOMParser === 'undefined') {
    return { vbX: 0, vbY: 0, vbW: 240, vbH: 160, items: [] };
  }

  const doc = new DOMParser().parseFromString(trimmed, 'image/svg+xml');
  const svgEl = doc.querySelector('svg');
  if (!svgEl) {
    return { vbX: 0, vbY: 0, vbW: 240, vbH: 160, items: [] };
  }

  let vbX = 0;
  let vbY = 0;
  let vbW = 240;
  let vbH = 160;

  const vbAttr = svgEl.getAttribute('viewBox');
  if (vbAttr) {
    const parts = vbAttr
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      [vbX, vbY, vbW, vbH] = parts;
    }
  } else {
    const wAttr = parseFloat(svgEl.getAttribute('width') || '');
    const hAttr = parseFloat(svgEl.getAttribute('height') || '');
    if (Number.isFinite(wAttr) && wAttr > 0) vbW = wAttr;
    if (Number.isFinite(hAttr) && hAttr > 0) vbH = hAttr;
  }

  vbW = Math.max(10, vbW);
  vbH = Math.max(10, vbH);

  const styleMap = extractSvgStyleMap(svgEl);
  const shapeElements = Array.from(
    svgEl.querySelectorAll('path, rect, circle, ellipse, polygon, polyline')
  );

  const items: ParsedVectorItem[] = [];
  const serializer = new XMLSerializer();

  shapeElements.forEach((el, idx) => {
    const tag = el.tagName.toLowerCase();
    let shapes: AEBezierShape[] = [];

    if (tag === 'path') {
      shapes = parseSvgPathD(el.getAttribute('d') || '');
    } else if (tag === 'rect') {
      const x = parseFloat(el.getAttribute('x') || '0');
      const y = parseFloat(el.getAttribute('y') || '0');
      const w = parseFloat(el.getAttribute('width') || '0');
      const h = parseFloat(el.getAttribute('height') || '0');
      if (w > 0 && h > 0) shapes = [rectToBezier(x, y, w, h)];
    } else if (tag === 'circle') {
      const cx = parseFloat(el.getAttribute('cx') || '0');
      const cy = parseFloat(el.getAttribute('cy') || '0');
      const r = parseFloat(el.getAttribute('r') || '0');
      if (r > 0) shapes = [ellipseToBezier(cx, cy, r, r)];
    } else if (tag === 'ellipse') {
      const cx = parseFloat(el.getAttribute('cx') || '0');
      const cy = parseFloat(el.getAttribute('cy') || '0');
      const rx = parseFloat(el.getAttribute('rx') || '0');
      const ry = parseFloat(el.getAttribute('ry') || '0');
      if (rx > 0 && ry > 0) shapes = [ellipseToBezier(cx, cy, rx, ry)];
    } else if (tag === 'polygon') {
      shapes = pointsToBezier(el.getAttribute('points') || '', true);
    } else if (tag === 'polyline') {
      shapes = pointsToBezier(el.getAttribute('points') || '', false);
    }

    if (shapes.length === 0) return;

    const bounds = computeShapesBounds(shapes);
    const elemW = Math.max(2, bounds.maxX - bounds.minX);
    const elemH = Math.max(2, bounds.maxY - bounds.minY);
    const elemCx = (bounds.minX + bounds.maxX) / 2;
    const elemCy = (bounds.minY + bounds.maxY) / 2;

    // Center vertices around (0, 0) for native AE Shape Layer Anchor alignment
    const centeredShapes: AEBezierShape[] = shapes.map((s) => ({
      vertices: s.vertices.map(([vx, vy]) => [
        Number((vx - elemCx).toFixed(2)),
        Number((vy - elemCy).toFixed(2)),
      ]),
      inTangents: s.inTangents.map(([ix, iy]) => [
        Number(ix.toFixed(2)),
        Number(iy.toFixed(2)),
      ]),
      outTangents: s.outTangents.map(([ox, oy]) => [
        Number(ox.toFixed(2)),
        Number(oy.toFixed(2)),
      ]),
      closed: s.closed,
    }));

    const fillRaw = getAttrInherited(el, 'fill', styleMap);
    const strokeRaw = getAttrInherited(el, 'stroke', styleMap);
    const swRaw = parseFloat(getAttrInherited(el, 'stroke-width', styleMap) || '0');

    const fill =
      fillRaw === 'none'
        ? null
        : rgbCssToHex(fillRaw) ?? '#000000';
    const stroke =
      strokeRaw && strokeRaw !== 'none' ? rgbCssToHex(strokeRaw) : null;
    const strokeWidth = Number.isFinite(swRaw) ? swRaw : 0;

    // Build an isolated SVG snippet framed tightly to this item's bounding box
    const clone = el.cloneNode(true) as Element;
    if (fill) clone.setAttribute('fill', fill);
    else clone.setAttribute('fill', 'none');
    if (stroke) {
      clone.setAttribute('stroke', stroke);
      if (strokeWidth > 0) {
        clone.setAttribute('stroke-width', String(strokeWidth));
      }
    }
    const pad = Math.max(strokeWidth, 1);
    const itemSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${
      bounds.minX - pad
    } ${bounds.minY - pad} ${elemW + pad * 2} ${elemH + pad * 2}">${serializer.serializeToString(
      clone
    )}</svg>`;

    items.push({
      id: el.getAttribute('id') || `Shape_${idx + 1}`,
      name: el.getAttribute('id') || `${tag}_${idx + 1}`,
      markup: itemSvg,
      centerX: (elemCx - vbX) / vbW - 0.5,
      centerY: (elemCy - vbY) / vbH - 0.5,
      widthFrac: elemW / vbW,
      heightFrac: elemH / vbH,
      fill,
      stroke,
      strokeWidth,
      shapes: centeredShapes,
      vbWidth: elemW,
      vbHeight: elemH,
    });
  });

  // Sort left-to-right so neighbor spring propagation follows visual reading order!
  items.sort((a, b) => a.centerX - b.centerX);

  return { vbX, vbY, vbW, vbH, items };
}
