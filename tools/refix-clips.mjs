/**
 * 重切「首帧过暗」的预览片：在片头范围里按亮度挑一个更好的起始点。
 *
 * 做法：取头部 16MB → ffmpeg 每 0.5s 采一帧算平均亮度(YAVG) → 选亮度最高的 4 秒窗口
 * → 从那里重切 → 复核首帧亮度。
 *
 *   node tools/refix-clips.mjs [--threshold 30] [--min-gain 6]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = dirname(HERE);
const argv = process.argv.slice(2);
const argVal = (n, d) => {
  const i = argv.indexOf('--' + n);
  return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : d;
};

const THRESHOLD = argVal('threshold', 30);
const MIN_GAIN = argVal('min-gain', 6);
const HEAD_MB = 16;
const SECS = 4;
const CLIPS = join(PKG, 'library', 'clips');
const BASE = 'https://github.com/lemomo-ai/lemo-opuscar/releases/download/films/';
const tmp = join(tmpdir(), 'lemo-refix');
mkdirSync(tmp, { recursive: true });

const styles = JSON.parse(readFileSync(join(PKG, 'lib', 'styles.json'), 'utf8').replace(/^\uFEFF/, ''));

function lumaOfFirstFrame(file) {
  const p = spawnSync('ffmpeg', ['-v', 'info', '-i', file, '-vf',
    'select=eq(n\\,0),signalstats,metadata=mode=print', '-frames:v', '1', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = /lavfi\.signalstats\.YAVG=([\d.]+)/.exec((p.stderr || '') + (p.stdout || ''));
  return m ? Number(m[1]) : -1;
}

/** 采样：返回 [{t, y}]。 */
function sampleLuma(file, upto) {
  const p = spawnSync('ffmpeg', ['-v', 'info', '-i', file, '-t', String(upto), '-vf',
    'fps=2,signalstats,metadata=mode=print', '-f', 'null', '-'], { encoding: 'utf8' });
  const text = (p.stderr || '') + (p.stdout || '');
  const lines = text.split('\n');
  const out = [];
  let cur = null;
  for (const line of lines) {
    const pt = /pts_time:([\d.]+)/.exec(line);
    if (pt) {
      if (cur && cur.y >= 0) out.push(cur);
      cur = { t: Number(pt[1]), y: -1 };
      continue;
    }
    const yv = /lavfi\.signalstats\.YAVG=([\d.]+)/.exec(line);
    if (yv && cur) cur.y = Number(yv[1]);
  }
  if (cur && cur.y >= 0) out.push(cur);
  return out;
}

function cut(src, out, ss) {
  const ff = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(ss), '-i', src, '-t', String(SECS), '-an',
    '-vf', 'scale=480:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '31',
    '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { encoding: 'utf8' });
  return ff.status === 0 && existsSync(out) && statSync(out).size > 2000;
}

async function head(slug) {
  const res = await fetch(BASE + slug + '.mp4', { headers: { Range: `bytes=0-${HEAD_MB * 1024 * 1024 - 1}` } });
  if (res.status !== 200 && res.status !== 206) throw new Error('http ' + res.status);
  const f = join(tmp, slug + '.head.mp4');
  writeFileSync(f, Buffer.from(await res.arrayBuffer()));
  return f;
}

const targets = [];
for (const s of styles) {
  const file = join(CLIPS, s.slug + '.mp4');
  if (!existsSync(file)) {
    targets.push({ slug: s.slug, reason: 'missing', y: -1 });
    continue;
  }
  const y = lumaOfFirstFrame(file);
  if (y >= 0 && y < THRESHOLD) targets.push({ slug: s.slug, reason: 'dark', y });
}

console.log(`待处理 ${targets.length} 个（阈值 YAVG<${THRESHOLD}）`);

let fixed = 0;
for (let i = 0; i < targets.length; i += 1) {
  const { slug, y: oldY } = targets[i];
  process.stdout.write(`[${i + 1}/${targets.length}] ${slug.padEnd(22)} y=${oldY.toFixed(1)} `);
  try {
    const src = await head(slug);
    const samples = sampleLuma(src, 8).filter((s) => s.y >= 0);
    if (samples.length === 0) {
      console.log('no samples');
      rmSync(src, { force: true });
      continue;
    }
    // 找亮度最高的 4 秒窗口（用窗口内均值）
    let best = { ss: 0, score: -1 };
    for (const s of samples) {
      const win = samples.filter((x) => x.t >= s.t && x.t <= s.t + SECS);
      if (win.length < 2) continue;
      const score = win.reduce((n, x) => n + x.y, 0) / win.length;
      if (score > best.score) best = { ss: s.t, score };
    }
    const dst = join(CLIPS, slug + '.mp4');
    const tmpOut = join(tmp, slug + '.out.mp4');
    if (!cut(src, tmpOut, best.ss)) {
      console.log('cut failed');
      rmSync(src, { force: true });
      continue;
    }
    const newY = lumaOfFirstFrame(tmpOut);
    if (newY > oldY + MIN_GAIN || (oldY < 0 && newY > 0)) {
      renameSync(tmpOut, dst);
      fixed += 1;
      console.log(`-> ss=${best.ss.toFixed(1)}s  y=${newY.toFixed(1)}  ${Math.round(statSync(dst).size / 1024)}KB`);
    } else {
      rmSync(tmpOut, { force: true });
      console.log(`-> best ss=${best.ss.toFixed(1)}s y=${newY.toFixed(1)}（提升不足，保留原样）`);
    }
    rmSync(src, { force: true });
  } catch (e) {
    console.log('FAIL ' + e.message);
  }
}

console.log(`\n重切 ${fixed} 个`);
