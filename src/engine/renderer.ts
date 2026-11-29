import {
  BoxRect,
  ElasticConfig,
  FONT_OPTIONS,
  HandCircleState,
  LetterPointAnchor,
  LetterSpringState,
  PhysicsState,
  PointerState,
  PullState,
  RecordedFrame,
} from '../types/elastic';
import { GlyphLayout } from './physics';
import { ParsedVectorItem, parseSvgToVectorItems } from './svgPathParser';

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export interface LetterPointHit {
  letterIndex: number;
  anchor: LetterPointAnchor;
}

export interface MotionPathOverlay {
  handPoints: { x: number; y: number; isKey?: boolean }[];
  boxPoints: { x: number; y: number; isKey?: boolean }[];
}

interface GlyphSprite {
  canvas: HTMLCanvasElement;
  logicalWidth: number;
  logicalHeight: number;
  advance: number;
}

const SPRITE_SCALE = 3;
const SLICE_COUNT = 30;

export class ElasticRenderer {
  private glyphCache = new Map<string, GlyphSprite>();
  private svgItemSprites = new Map<string, HTMLCanvasElement>();
  private parsedSvgCache: { key: string; items: ParsedVectorItem[] } | null = null;
  private svgImage: HTMLImageElement | null = null;
  private svgCanvas: HTMLCanvasElement | null = null;
  private lastSvgKey = '';

  public clearCache(): void {
    this.glyphCache.clear();
  }

  private getFontSpec(config: ElasticConfig, fontSize: number): string {
    const font = FONT_OPTIONS.find((f) => f.id === config.fontId) ?? FONT_OPTIONS[0];
    return `${font.weight} ${fontSize}px ${font.family}`;
  }

  private getParsedSvgItems(svgMarkup: string): ParsedVectorItem[] {
    const trimmed = svgMarkup.trim();
    if (!trimmed) return [];
    if (this.parsedSvgCache && this.parsedSvgCache.key === trimmed) {
      return this.parsedSvgCache.items;
    }
    const parsed = parseSvgToVectorItems(trimmed);
    this.parsedSvgCache = { key: trimmed, items: parsed.items };
    return parsed.items;
  }

  private ensureRasterCanvas(
    key: string,
    svgMarkup: string,
    onReady: (c: HTMLCanvasElement) => void
  ): void {
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      const w = Math.max(48, img.naturalWidth || 320);
      const h = Math.max(48, img.naturalHeight || 320);
      const scale = Math.min(4, 900 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.round(w * scale);
      c.height = Math.round(h * scale);
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, c.width, c.height);
      }
      onReady(c);
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
    };
    img.src = url;
    this.svgImage = img;
  }

  private ensureSvgRaster(svgMarkup: string): HTMLCanvasElement | null {
    const trimmed = svgMarkup.trim();
    if (!trimmed) return null;

    if (trimmed === this.lastSvgKey && this.svgCanvas) {
      return this.svgCanvas;
    }

    this.lastSvgKey = trimmed;
    this.ensureRasterCanvas(trimmed, trimmed, (c) => {
      this.svgCanvas = c;
    });
    return this.svgCanvas;
  }

  private ensureItemRaster(
    svgMarkup: string,
    item: ParsedVectorItem
  ): HTMLCanvasElement | null {
    const cacheKey = `${svgMarkup.length}|${item.id}|${item.markup}`;
    const existing = this.svgItemSprites.get(cacheKey);
    if (existing) return existing;
    if (!this.svgItemSprites.has(cacheKey + '_pending')) {
      this.svgItemSprites.set(cacheKey + '_pending', document.createElement('canvas'));
      this.ensureRasterCanvas(cacheKey, item.markup, (c) => {
        this.svgItemSprites.set(cacheKey, c);
      });
    }
    return null;
  }

  private getGlyphSprite(
    char: string,
    config: ElasticConfig,
    baseFontSize: number
  ): GlyphSprite {
    const key = `${config.fontId}|${config.textColor}|${baseFontSize}|${char}`;
    const existing = this.glyphCache.get(key);
    if (existing) return existing;

    const measureCanvas = document.createElement('canvas');
    const mCtx = measureCanvas.getContext('2d')!;
    const fontSpec = this.getFontSpec(config, baseFontSize);
    mCtx.font = fontSpec;
    const metrics = mCtx.measureText(char);

    const advance = Math.max(metrics.width, baseFontSize * 0.22);
    const padX = baseFontSize * 0.28;
    const padY = baseFontSize * 0.24;
    const logicalWidth = Math.ceil(advance + padX * 2);
    const logicalHeight = Math.ceil(baseFontSize * 1.15 + padY * 2);

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(4, Math.ceil(logicalWidth * SPRITE_SCALE));
    canvas.height = Math.max(4, Math.ceil(logicalHeight * SPRITE_SCALE));

    const ctx = canvas.getContext('2d')!;
    ctx.scale(SPRITE_SCALE, SPRITE_SCALE);
    ctx.font = fontSpec;
    ctx.fillStyle = config.textColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, logicalWidth / 2, logicalHeight / 2 + baseFontSize * 0.04);

    const sprite: GlyphSprite = {
      canvas,
      logicalWidth,
      logicalHeight,
      advance,
    };
    this.glyphCache.set(key, sprite);
    return sprite;
  }

  /**
   * Computes static normalized layout of glyphs inside the current box.
   */
  public computeLayouts(config: ElasticConfig, box: BoxRect): {
    layouts: GlyphLayout[];
    sprites: GlyphSprite[];
    scaleToBoxX: number;
    scaleToBoxY: number;
    baseFontSize: number;
  } {
    const innerW = Math.max(24, box.width - config.paddingX * 2);
    const innerH = Math.max(24, box.height - config.paddingY * 2);

    if (config.sourceMode === 'svg') {
      const items = this.getParsedSvgItems(config.svgMarkup);
      if (items.length >= 2) {
        const layouts: GlyphLayout[] = items.map((item, i) => ({
          index: i,
          char: item.name,
          baseCenterX: item.centerX * innerW,
          baseCenterY: item.centerY * innerH,
          baseWidth: Math.max(12, item.widthFrac * innerW),
          baseHeight: Math.max(12, item.heightFrac * innerH),
        }));
        return {
          layouts,
          sprites: [],
          scaleToBoxX: 1,
          scaleToBoxY: 1,
          baseFontSize: innerH,
        };
      }

      // Single-shape SVG: slice into 5 elastic columns so it bends smoothly
      const segments = 5;
      const segW = innerW / segments;
      const layouts: GlyphLayout[] = [];
      for (let i = 0; i < segments; i++) {
        layouts.push({
          index: i,
          char: `SVG_${i}`,
          baseCenterX: -innerW / 2 + segW * (i + 0.5),
          baseCenterY: 0,
          baseWidth: segW,
          baseHeight: innerH,
        });
      }
      return {
        layouts,
        sprites: [],
        scaleToBoxX: 1,
        scaleToBoxY: 1,
        baseFontSize: innerH,
      };
    }

    const rawText = config.text.length > 0 ? config.text : 'ELASTIC';
    const chars = Array.from(rawText);
    const baseFontSize = 140;

    const sprites = chars.map((c) => this.getGlyphSprite(c, config, baseFontSize));
    const trackingPx = config.letterSpacing * baseFontSize;

    const totalAdvance =
      sprites.reduce((sum, s) => sum + s.advance, 0) +
      Math.max(0, chars.length - 1) * trackingPx;

    // Fit glyphs cleanly into box inner bounds (squash/stretch fills box just like video!)
    const refHeight = baseFontSize * 0.78;
    const scaleToBoxX = innerW / Math.max(10, totalAdvance);
    const scaleToBoxY = innerH / Math.max(10, refHeight);

    const layouts: GlyphLayout[] = [];
    let cursorX = -totalAdvance / 2;

    for (let i = 0; i < chars.length; i++) {
      const sprite = sprites[i];
      const cx = (cursorX + sprite.advance / 2) * scaleToBoxX;
      layouts.push({
        index: i,
        char: chars[i],
        baseCenterX: cx,
        baseCenterY: 0,
        baseWidth: sprite.logicalWidth * scaleToBoxX,
        baseHeight: sprite.logicalHeight * scaleToBoxY,
      });
      cursorX += sprite.advance + trackingPx;
    }

    return {
      layouts,
      sprites,
      scaleToBoxX,
      scaleToBoxY,
      baseFontSize,
    };
  }

  /**
   * Renders the full frame (artboard, box, elastic glyphs/SVG, and optional UI handles).
   */
  public renderFrame(
    ctx: CanvasRenderingContext2D,
    stageWidth: number,
    stageHeight: number,
    config: ElasticConfig,
    physicsState: PhysicsState | null,
    playbackFrame: RecordedFrame | null,
    pointer: PointerState,
    options: {
      showHandles: boolean;
      isHoveredOrActive: boolean;
      activeHandle: HandleId | null;
      showPushRing: boolean;
      pushRadius: number;
      pull?: PullState;
      snapDistance?: number;
      forceTransparent?: boolean;
      showLetterPoints?: boolean;
      focusedLetterIndex?: number | null;
      hoveredLetterPoint?: LetterPointHit | null;
      activeLetterPoint?: LetterPointHit | null;
      handCircle?: HandCircleState;
      showHandCircle?: boolean;
      motionPaths?: MotionPathOverlay;
    }
  ): void {
    const box = playbackFrame ? playbackFrame.box : physicsState!.box;

    ctx.save();
    // 1. Artboard background
    ctx.clearRect(0, 0, stageWidth, stageHeight);
    if (!options.forceTransparent && config.artboardBg !== 'transparent') {
      ctx.fillStyle = config.artboardBg === 'light' ? '#ECECEC' : '#181B20';
      ctx.fillRect(0, 0, stageWidth, stageHeight);
    }

    // Center coordinate system on stage center
    const cx = stageWidth / 2;
    const cy = stageHeight / 2;
    ctx.translate(cx, cy);

    const left = box.x - box.width / 2;
    const top = box.y - box.height / 2;

    // 2. Box Fill & Optional Clipping
    ctx.save();
    if (config.showBox) {
      this.roundedRectPath(ctx, left, top, box.width, box.height, config.borderRadius);
      ctx.fillStyle = config.boxColor;
      ctx.fill();

      if (config.clipToBox) {
        ctx.clip();
      }
    }

    // 3. Elastic Content (Text or SVG)
    const { layouts, sprites, scaleToBoxX, scaleToBoxY } = this.computeLayouts(
      config,
      box
    );

    if (config.sourceMode === 'svg') {
      const items = this.getParsedSvgItems(config.svgMarkup);
      if (items.length >= 2) {
        this.renderMultiShapeSvg(
          ctx,
          items,
          box,
          config,
          layouts,
          physicsState,
          playbackFrame
        );
      } else {
        const svgCanvas = this.ensureSvgRaster(config.svgMarkup);
        if (svgCanvas) {
          this.renderElasticSvg(
            ctx,
            svgCanvas,
            box,
            config,
            layouts,
            physicsState,
            playbackFrame
          );
        }
      }
    } else {
      for (let i = 0; i < layouts.length; i++) {
        const layout = layouts[i];
        const sprite = sprites[i];
        if (!sprite || layout.char === ' ') continue;

        let offX = 0;
        let offY = 0;
        let sX = 1;
        let sY = 1;
        let bendTopX = 0;
        let bendMidX = 0;
        let rot = 0;

        if (playbackFrame && playbackFrame.glyphs[i]) {
          const g = playbackFrame.glyphs[i];
          offX = g.x - (box.x + layout.baseCenterX);
          offY = g.y - (box.y + layout.baseCenterY);
          sX = g.scaleX;
          sY = g.scaleY;
          bendTopX = Math.tan((g.skewDeg * Math.PI) / 180) * (layout.baseHeight * 0.35);
          bendMidX = g.bendMidX;
          rot = (g.rotDeg * Math.PI) / 180;
        } else if (physicsState && physicsState.letters[i]) {
          const l = physicsState.letters[i];
          offX = l.offsetX;
          offY = l.offsetY;
          sX = l.scaleX;
          sY = l.scaleY;
          bendTopX = l.bendTopX;
          bendMidX = l.bendMidX;
          rot = l.rot;
        }

        const drawW = sprite.logicalWidth * scaleToBoxX * sX;
        const drawH = sprite.logicalHeight * scaleToBoxY * sY;
        const gx = box.x + layout.baseCenterX + offX;
        const gy = box.y + layout.baseCenterY + offY;

        ctx.save();
        ctx.translate(gx, gy);
        ctx.rotate(rot);

        // Draw glyph in horizontal slices for smooth rubber curve deformation
        const srcH = sprite.canvas.height;
        const srcW = sprite.canvas.width;
        const sliceSrcH = srcH / SLICE_COUNT;
        const sliceDstH = drawH / SLICE_COUNT;

        for (let s = 0; s < SLICE_COUNT; s++) {
          // u from -0.5 (top) to +0.5 (bottom)
          const tNorm = (s + 0.5) / SLICE_COUNT; // 0..1
          const u = tNorm - 0.5;

          // Parabolic S-curve: top bends by bendTopX, middle bows by bendMidX, bottom anchors slightly
          const bowWeight = 4 * tNorm * (1 - tNorm); // peaks at 1 in middle, 0 at ends
          const topWeight = 0.5 - tNorm; // +0.5 at top, -0.5 at bottom
          const sliceDx = topWeight * bendTopX + bowWeight * bendMidX;

          // Slight local pinch/bulge when bending strongly
          const pinchScale = 1 + bowWeight * Math.abs(bendMidX) * 0.0012;
          const sliceW = drawW * pinchScale;

          ctx.drawImage(
            sprite.canvas,
            0,
            s * sliceSrcH,
            srcW,
            sliceSrcH + 0.6,
            -sliceW / 2 + sliceDx,
            -drawH / 2 + s * sliceDstH,
            sliceW,
            sliceDstH + 0.65
          );
        }

        ctx.restore();
      }
    }

    ctx.restore();

    // 4. Box Stroke
    if (config.showBox && config.borderWidth > 0) {
      ctx.save();
      this.roundedRectPath(ctx, left, top, box.width, box.height, config.borderRadius);
      ctx.strokeStyle = config.borderColor;
      ctx.lineWidth = config.borderWidth;
      ctx.stroke();
      ctx.restore();
    }

    // 4.5 Motion Paths for Keyframe Animation (never baked into exports)
    if (options.showHandles && options.motionPaths) {
      this.drawMotionPaths(ctx, options.motionPaths);
    }

    // 5. Figma / AE Selection Overlay & Handles (never baked into transparent video exports)
    if (options.showHandles && options.isHoveredOrActive) {
      this.drawSelectionOverlay(ctx, box, options.activeHandle);
    }

    // 5.5 Top / Center / Bottom Letter Control Points
    if (options.showHandles && (options.showLetterPoints || options.focusedLetterIndex !== null && options.focusedLetterIndex !== undefined)) {
      this.drawLetterControlPoints(
        ctx,
        box,
        layouts,
        physicsState,
        Boolean(options.showLetterPoints),
        options.focusedLetterIndex ?? null,
        options.hoveredLetterPoint ?? null,
        options.activeLetterPoint ?? null
      );
    }

    // 5.8 Hand Force Circle (Cercle de la main)
    if (options.showHandles && options.handCircle && (options.showHandCircle || options.handCircle.active)) {
      this.drawHandCircle(ctx, options.handCircle);
    }

    // 6. Elastic Pull Tension Tether (visible only while pulling a letter)
    if (options.showHandles && options.pull?.active) {
      const pull = options.pull;
      const dx = pull.currentX - pull.startX;
      const dy = pull.currentY - pull.startY;
      const dist = Math.hypot(dx, dy);
      const snapDist = Math.max(50, options.snapDistance ?? 135);
      const ratio = Math.min(1, dist / snapDist);

      const color =
        ratio > 0.82 ? '#EF4444' : ratio > 0.55 ? '#F59E0B' : '#0EA5E9';

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pull.anchorWorldX, pull.anchorWorldY);
      ctx.lineTo(pull.currentX, pull.currentY);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.75;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // Anchor dot
      ctx.beginPath();
      ctx.arc(pull.anchorWorldX, pull.anchorWorldY, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();

      // Tension progress ring around cursor
      ctx.beginPath();
      ctx.arc(pull.currentX, pull.currentY, 13, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        pull.currentX,
        pull.currentY,
        13,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * ratio
      );
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }

    // 7. Subtle Cursor Sculpting Ring
    if (
      options.showPushRing &&
      pointer.active &&
      !options.activeHandle &&
      !options.pull?.active
    ) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(pointer.x, pointer.y, options.pushRadius * 0.48, 0, Math.PI * 2);
      ctx.strokeStyle = pointer.pressing
        ? 'rgba(14, 165, 233, 0.7)'
        : 'rgba(14, 165, 233, 0.35)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([4, 4]);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  private renderElasticSvg(
    ctx: CanvasRenderingContext2D,
    svgCanvas: HTMLCanvasElement,
    box: BoxRect,
    config: ElasticConfig,
    layouts: GlyphLayout[],
    physicsState: PhysicsState | null,
    playbackFrame: RecordedFrame | null
  ): void {
    const innerW = Math.max(24, box.width - config.paddingX * 2);
    const innerH = Math.max(24, box.height - config.paddingY * 2);
    const segments = layouts.length;
    const srcSegW = svgCanvas.width / segments;
    const dstSegW = innerW / segments;

    for (let i = 0; i < segments; i++) {
      const layout = layouts[i];
      let offX = 0;
      let offY = 0;
      let sX = 1;
      let sY = 1;
      let bendTopX = 0;
      let bendMidX = 0;
      let rot = 0;

      if (playbackFrame && playbackFrame.glyphs[i]) {
        const g = playbackFrame.glyphs[i];
        offX = g.x - (box.x + layout.baseCenterX);
        offY = g.y - (box.y + layout.baseCenterY);
        sX = g.scaleX;
        sY = g.scaleY;
        bendTopX = Math.tan((g.skewDeg * Math.PI) / 180) * (innerH * 0.35);
        bendMidX = g.bendMidX;
        rot = (g.rotDeg * Math.PI) / 180;
      } else if (physicsState && physicsState.letters[i]) {
        const l = physicsState.letters[i];
        offX = l.offsetX;
        offY = l.offsetY;
        sX = l.scaleX;
        sY = l.scaleY;
        bendTopX = l.bendTopX;
        bendMidX = l.bendMidX;
        rot = l.rot;
      }

      const drawW = dstSegW * sX;
      const drawH = innerH * sY;
      const gx = box.x + layout.baseCenterX + offX;
      const gy = box.y + layout.baseCenterY + offY;

      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rot);

      const sliceSrcH = svgCanvas.height / SLICE_COUNT;
      const sliceDstH = drawH / SLICE_COUNT;

      for (let s = 0; s < SLICE_COUNT; s++) {
        const tNorm = (s + 0.5) / SLICE_COUNT;
        const bowWeight = 4 * tNorm * (1 - tNorm);
        const topWeight = 0.5 - tNorm;
        const sliceDx = topWeight * bendTopX + bowWeight * bendMidX;

        ctx.drawImage(
          svgCanvas,
          i * srcSegW,
          s * sliceSrcH,
          srcSegW + 0.6,
          sliceSrcH + 0.6,
          -drawW / 2 + sliceDx,
          -drawH / 2 + s * sliceDstH,
          drawW + 0.6,
          sliceDstH + 0.65
        );
      }

      ctx.restore();
    }
  }

  private renderMultiShapeSvg(
    ctx: CanvasRenderingContext2D,
    items: ParsedVectorItem[],
    box: BoxRect,
    config: ElasticConfig,
    layouts: GlyphLayout[],
    physicsState: PhysicsState | null,
    playbackFrame: RecordedFrame | null
  ): void {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const layout = layouts[i];
      if (!layout) continue;
      const spriteCanvas = this.ensureItemRaster(config.svgMarkup, item);
      if (!spriteCanvas) continue;

      let offX = 0;
      let offY = 0;
      let sX = 1;
      let sY = 1;
      let bendTopX = 0;
      let bendMidX = 0;
      let rot = 0;

      if (playbackFrame && playbackFrame.glyphs[i]) {
        const g = playbackFrame.glyphs[i];
        offX = g.x - (box.x + layout.baseCenterX);
        offY = g.y - (box.y + layout.baseCenterY);
        sX = g.scaleX;
        sY = g.scaleY;
        bendTopX = Math.tan((g.skewDeg * Math.PI) / 180) * (layout.baseHeight * 0.35);
        bendMidX = g.bendMidX;
        rot = (g.rotDeg * Math.PI) / 180;
      } else if (physicsState && physicsState.letters[i]) {
        const l = physicsState.letters[i];
        offX = l.offsetX;
        offY = l.offsetY;
        sX = l.scaleX;
        sY = l.scaleY;
        bendTopX = l.bendTopX;
        bendMidX = l.bendMidX;
        rot = l.rot;
      }

      const drawW = layout.baseWidth * sX;
      const drawH = layout.baseHeight * sY;
      const gx = box.x + layout.baseCenterX + offX;
      const gy = box.y + layout.baseCenterY + offY;

      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(rot);

      const srcH = spriteCanvas.height;
      const srcW = spriteCanvas.width;
      const sliceSrcH = srcH / SLICE_COUNT;
      const sliceDstH = drawH / SLICE_COUNT;

      for (let s = 0; s < SLICE_COUNT; s++) {
        const tNorm = (s + 0.5) / SLICE_COUNT;
        const bowWeight = 4 * tNorm * (1 - tNorm);
        const topWeight = 0.5 - tNorm;
        const sliceDx = topWeight * bendTopX + bowWeight * bendMidX;
        const pinchScale = 1 + bowWeight * Math.abs(bendMidX) * 0.0012;
        const sliceW = drawW * pinchScale;

        ctx.drawImage(
          spriteCanvas,
          0,
          s * sliceSrcH,
          srcW,
          sliceSrcH + 0.6,
          -sliceW / 2 + sliceDx,
          -drawH / 2 + s * sliceDstH,
          sliceW,
          sliceDstH + 0.65
        );
      }

      ctx.restore();
    }
  }

  private drawSelectionOverlay(
    ctx: CanvasRenderingContext2D,
    box: BoxRect,
    activeHandle: HandleId | null
  ): void {
    const left = box.x - box.width / 2;
    const top = box.y - box.height / 2;
    const right = left + box.width;
    const bottom = top + box.height;

    ctx.save();
    // Sharp selection outline
    ctx.strokeStyle = '#0D99FF';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, box.width, box.height);

    // 8 resize handles
    const handles: { id: HandleId; x: number; y: number }[] = [
      { id: 'nw', x: left, y: top },
      { id: 'n', x: box.x, y: top },
      { id: 'ne', x: right, y: top },
      { id: 'e', x: right, y: box.y },
      { id: 'se', x: right, y: bottom },
      { id: 's', x: box.x, y: bottom },
      { id: 'sw', x: left, y: bottom },
      { id: 'w', x: left, y: box.y },
    ];

    for (const h of handles) {
      const size = activeHandle === h.id ? 9 : 7.5;
      ctx.fillStyle = activeHandle === h.id ? '#0D99FF' : '#FFFFFF';
      ctx.strokeStyle = '#0D99FF';
      ctx.lineWidth = 1.5;
      ctx.fillRect(h.x - size / 2, h.y - size / 2, size, size);
      ctx.strokeRect(h.x - size / 2, h.y - size / 2, size, size);
    }

    // Top move grip bar above selection box
    const gripW = 40;
    const gripH = 6;
    const gripX = box.x - gripW / 2;
    const gripY = top - 16;
    this.roundedRectPath(ctx, gripX, gripY, gripW, gripH, 3);
    ctx.fillStyle = '#0D99FF';
    ctx.fill();

    // Blue dimension badge directly below box (matching video)
    const label = `${Math.round(box.width)} × ${Math.round(box.height)}`;
    ctx.font = '600 11px "IBM Plex Mono", monospace';
    const textW = ctx.measureText(label).width;
    const badgeW = textW + 14;
    const badgeH = 21;
    const badgeX = box.x - badgeW / 2;
    const badgeY = bottom + 10;

    this.roundedRectPath(ctx, badgeX, badgeY, badgeW, badgeH, 4);
    ctx.fillStyle = '#0D99FF';
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, box.x, badgeY + badgeH / 2 + 0.5);

    ctx.restore();
  }

  private roundedRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    const radius = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    if (radius === 0) {
      ctx.rect(x, y, w, h);
    } else {
      ctx.moveTo(x + radius, y);
      ctx.lineTo(x + w - radius, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
      ctx.lineTo(x + w, y + h - radius);
      ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
      ctx.lineTo(x + radius, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
      ctx.lineTo(x, y + radius);
      ctx.quadraticCurveTo(x, y, x + radius, y);
    }
    ctx.closePath();
  }

  private drawMotionPaths(
    ctx: CanvasRenderingContext2D,
    paths: MotionPathOverlay
  ): void {
    const drawSpline = (
      pts: { x: number; y: number; isKey?: boolean }[],
      stroke: string,
      dotColor: string
    ) => {
      if (pts.length === 0) return;
      ctx.save();
      if (pts.length >= 2) {
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i].x, pts[i].y);
        }
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      for (const p of pts) {
        if (!p.isKey) continue;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
        ctx.strokeStyle = '#0D0F12';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
      ctx.restore();
    };

    drawSpline(paths.boxPoints, 'rgba(167, 139, 250, 0.65)', '#A78BFA');
    drawSpline(paths.handPoints, 'rgba(56, 189, 248, 0.75)', '#38BDF8');
  }

  private drawLetterControlPoints(
    ctx: CanvasRenderingContext2D,
    box: BoxRect,
    layouts: GlyphLayout[],
    physicsState: PhysicsState | null,
    showAll: boolean,
    focusedIndex: number | null,
    hoveredHit: LetterPointHit | null,
    activeHit: LetterPointHit | null
  ): void {
    ctx.save();
    for (let i = 0; i < layouts.length; i++) {
      const l = layouts[i];
      if (l.char === ' ') continue;
      if (!showAll && focusedIndex !== i && hoveredHit?.letterIndex !== i && activeHit?.letterIndex !== i) {
        continue;
      }
      const st = physicsState?.letters[i] ?? null;
      const pts = getLetterPointCoords(box, l, st);

      // Subtle vertical stem connecting Top -> Center -> Bottom
      ctx.beginPath();
      ctx.moveTo(pts.top.x, pts.top.y);
      ctx.lineTo(pts.center.x, pts.center.y);
      ctx.lineTo(pts.bottom.x, pts.bottom.y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.stroke();
      ctx.setLineDash([]);

      const items: { anchor: LetterPointAnchor; x: number; y: number; color: string; label: string }[] = [
        { anchor: 'top', x: pts.top.x, y: pts.top.y, color: '#38BDF8', label: 'H' },
        { anchor: 'center', x: pts.center.x, y: pts.center.y, color: '#F4F6F8', label: 'C' },
        { anchor: 'bottom', x: pts.bottom.x, y: pts.bottom.y, color: '#A78BFA', label: 'B' },
      ];

      for (const item of items) {
        const isActive =
          activeHit?.letterIndex === i && activeHit.anchor === item.anchor;
        const isHovered =
          hoveredHit?.letterIndex === i && hoveredHit.anchor === item.anchor;
        const radius = isActive ? 6.5 : isHovered ? 5.8 : 4.4;

        ctx.beginPath();
        ctx.arc(item.x, item.y, radius, 0, Math.PI * 2);
        ctx.fillStyle = isActive || isHovered ? item.color : '#14171C';
        ctx.fill();
        ctx.lineWidth = 1.75;
        ctx.strokeStyle = item.color;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  private drawHandCircle(
    ctx: CanvasRenderingContext2D,
    hand: HandCircleState
  ): void {
    const r = Math.max(20, hand.radius);
    ctx.save();
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, r, 0, Math.PI * 2);
    ctx.fillStyle = hand.active
      ? 'rgba(14, 165, 233, 0.11)'
      : 'rgba(14, 165, 233, 0.04)';
    ctx.fill();
    ctx.strokeStyle = hand.active
      ? 'rgba(56, 189, 248, 0.85)'
      : 'rgba(56, 189, 248, 0.4)';
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Center grip target
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = hand.active ? '#38BDF8' : '#14171C';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Small crosshairs
    ctx.beginPath();
    ctx.moveTo(hand.x - 11, hand.y);
    ctx.lineTo(hand.x - 7, hand.y);
    ctx.moveTo(hand.x + 7, hand.y);
    ctx.lineTo(hand.x + 11, hand.y);
    ctx.moveTo(hand.x, hand.y - 11);
    ctx.lineTo(hand.x, hand.y - 7);
    ctx.moveTo(hand.x, hand.y + 7);
    ctx.lineTo(hand.x, hand.y + 11);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.restore();
  }
}

export function hitTestHandle(
  px: number,
  py: number,
  box: BoxRect,
  tolerance = 10
): HandleId | null {
  const left = box.x - box.width / 2;
  const top = box.y - box.height / 2;
  const right = left + box.width;
  const bottom = top + box.height;

  const handles: { id: HandleId; x: number; y: number }[] = [
    { id: 'nw', x: left, y: top },
    { id: 'n', x: box.x, y: top },
    { id: 'ne', x: right, y: top },
    { id: 'e', x: right, y: box.y },
    { id: 'se', x: right, y: bottom },
    { id: 's', x: box.x, y: bottom },
    { id: 'sw', x: left, y: bottom },
    { id: 'w', x: left, y: box.y },
  ];

  for (const h of handles) {
    if (Math.abs(px - h.x) <= tolerance && Math.abs(py - h.y) <= tolerance) {
      return h.id;
    }
  }
  return null;
}

export function isPointInBox(px: number, py: number, box: BoxRect): boolean {
  return (
    px >= box.x - box.width / 2 &&
    px <= box.x + box.width / 2 &&
    py >= box.y - box.height / 2 &&
    py <= box.y + box.height / 2
  );
}

export function isPointOnMoveGripOrBorder(
  px: number,
  py: number,
  box: BoxRect
): boolean {
  const left = box.x - box.width / 2;
  const right = box.x + box.width / 2;
  const top = box.y - box.height / 2;
  const bottom = box.y + box.height / 2;

  // Top move grip bar
  if (
    px >= box.x - 26 &&
    px <= box.x + 26 &&
    py >= top - 22 &&
    py <= top - 4
  ) {
    return true;
  }

  // Outer 10px border margin inside box
  if (isPointInBox(px, py, box)) {
    const nearEdge =
      px - left < 10 ||
      right - px < 10 ||
      py - top < 10 ||
      bottom - py < 10;
    if (nearEdge) return true;
  }

  return false;
}

export function hitTestGlyph(
  px: number,
  py: number,
  box: BoxRect,
  layouts: GlyphLayout[],
  physicsState: PhysicsState | null
): number | null {
  if (!isPointInBox(px, py, box) || layouts.length === 0) return null;

  let bestIdx: number | null = null;
  let bestDist = Infinity;

  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    if (l.char === ' ') continue;
    const stateL = physicsState?.letters[i];
    const cx = box.x + l.baseCenterX + (stateL ? stateL.offsetX : 0);
    const cy = box.y + l.baseCenterY + (stateL ? stateL.offsetY : 0);
    const dx = Math.abs(px - cx);
    const dy = Math.abs(py - cy);
    const halfW = Math.max(14, (l.baseWidth * (stateL ? stateL.scaleX : 1)) * 0.55);
    const halfH = Math.max(18, (l.baseHeight * (stateL ? stateL.scaleY : 1)) * 0.55);

    if (dx <= halfW && dy <= halfH) {
      const dist = dx + dy * 0.35;
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
  }

  return bestIdx;
}

export function getLetterPointCoords(
  box: BoxRect,
  layout: GlyphLayout,
  letterState: LetterSpringState | null
): {
  top: { x: number; y: number };
  center: { x: number; y: number };
  bottom: { x: number; y: number };
} {
  const offX = letterState ? letterState.offsetX : 0;
  const offY = letterState ? letterState.offsetY : 0;
  const sY = letterState ? letterState.scaleY : 1;
  const bendTopX = letterState ? letterState.bendTopX : 0;
  const bendMidX = letterState ? letterState.bendMidX : 0;

  const gx = box.x + layout.baseCenterX + offX;
  const gy = box.y + layout.baseCenterY + offY;
  const halfH = Math.max(18, layout.baseHeight * 0.28 * sY);

  return {
    top: { x: gx + bendTopX * 0.45, y: gy - halfH },
    center: { x: gx + bendMidX * 0.75, y: gy },
    bottom: { x: gx - bendTopX * 0.45, y: gy + halfH },
  };
}

export function hitTestLetterPoint(
  px: number,
  py: number,
  box: BoxRect,
  layouts: GlyphLayout[],
  physicsState: PhysicsState | null,
  tolerance = 12
): LetterPointHit | null {
  let bestHit: LetterPointHit | null = null;
  let bestDist = tolerance;

  for (let i = 0; i < layouts.length; i++) {
    const l = layouts[i];
    if (l.char === ' ') continue;
    const st = physicsState?.letters[i] ?? null;
    const pts = getLetterPointCoords(box, l, st);

    const candidates: { anchor: LetterPointAnchor; x: number; y: number }[] = [
      { anchor: 'top', x: pts.top.x, y: pts.top.y },
      { anchor: 'center', x: pts.center.x, y: pts.center.y },
      { anchor: 'bottom', x: pts.bottom.x, y: pts.bottom.y },
    ];

    for (const c of candidates) {
      const d = Math.hypot(px - c.x, py - c.y);
      if (d <= bestDist) {
        bestDist = d;
        bestHit = { letterIndex: i, anchor: c.anchor };
      }
    }
  }

  return bestHit;
}
