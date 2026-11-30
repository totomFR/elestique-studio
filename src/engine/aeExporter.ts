import { ElasticConfig, RecordedFrame, Take } from '../types/elastic';

function getTrimmedFrames(take: Take): RecordedFrame[] {
  if (!take.frames.length) return [];
  const filtered = take.frames.filter(
    (f) => f.time >= take.trimStart - 0.0001 && f.time <= take.trimEnd + 0.0001
  );
  return filtered.length > 0 ? filtered : take.frames;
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
