/**
 * 为 99 个风格生成「本地短预览片」。
 *
 * 做法：上游成片是 faststart MP4（moov 在文件头），所以只按 HTTP Range 取头部几 MB，
 * 就足够 ffmpeg 切出前几秒——不必下载整部片（整部 10–108 MB）。
 * 切出来的是 480p、无音轨、4 秒左右的小片段，悬停预览直接播它，秒开。
 *
 * 产物：library/clips/<slug>.mp4（可断点续传，已存在则跳过）
 *
 *   node tools/fetch-clips.mjs [--concurrency 4] [--head 8] [--secs 4]
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = dirname(HERE);

const argv = process.argv.slice(2);
function arg(name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? Number(argv[i + 1]) : fallback;
}

const CONCURRENCY = arg('concurrency', 4);
const HEAD_MB = arg('head', 8);
const RETRY_MB = Math.max(HEAD_MB * 2, 20);
const SECS = arg('secs', 4);
const START = 0.5;

const BASE = 'https://github.com/lemomo-ai/lemo-opuscar/releases/download/films/';
const CLIPS = join(PKG, 'library', 'clips');
const styles = JSON.parse(readFileSync(join(PKG, 'lib', 'styles.json'), 'utf8').replace(/^\uFEFF/, ''));

mkdirSync(CLIPS, { recursive: true });
const tmpDir = join(tmpdir(), 'lemo-clips');
mkdirSync(tmpDir, { recursive: true });

const t0 = Date.now();
let done = 0;
let skipped = 0;
let failed = [];

console.log(`clips -> ${CLIPS}`);
console.log(`styles=${styles.length} concurrency=${CONCURRENCY} head=${HEAD_MB}MB secs=${SECS}s`);

async function fetchHead(slug, mb) {
  const res = await fetch(BASE + slug + '.mp4', {
    headers: { Range: `bytes=0-${mb * 1024 * 1024 - 1}` },
  });
  if (res.status !== 200 && res.status !== 206) throw new Error('http ' + res.status);
  return Buffer.from(await res.arrayBuffer());
}

function cut(part, out) {
  const ff = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-ss', String(START), '-i', part, '-t', String(SECS), '-an',
      '-vf', 'scale=480:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast',
      '-crf', '31', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out],
    { encoding: 'utf8', windowsHide: true },
  );
  return { ok: ff.status === 0, err: (ff.stderr || '').trim().split('\n')[0] || '' };
}

function duration(file) {
  const p = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file], { encoding: 'utf8' });
  return Number((p.stdout || '').trim()) || 0;
}

async function one(slug) {
  const dst = join(CLIPS, slug + '.mp4');
  if (existsSync(dst) && statSync(dst).size > 2000) {
    skipped += 1;
    return;
  }
  const part = join(tmpDir, slug + '.part.mp4');
  const tmpOut = join(tmpDir, slug + '.out.mp4');
  try {
    for (const mb of [HEAD_MB, RETRY_MB]) {
      const buf = await fetchHead(slug, mb);
      writeFileSync(part, buf);
      const r = cut(part, tmpOut);
      if (r.ok && duration(tmpOut) >= 1.5) {
        renameSync(tmpOut, dst);
        done += 1;
        const kb = Math.round(statSync(dst).size / 1024);
        console.log(`  ok   ${slug.padEnd(24)} ${kb} KB  (head ${mb}MB)`);
        return;
      }
      console.log(`  retry ${slug.padEnd(23)} head=${mb}MB ${r.ok ? 'clip too short' : r.err}`);
    }
    failed.push(slug);
  } catch (e) {
    failed.push(slug + ': ' + e.message);
    console.log(`  FAIL ${slug}: ${e.message}`);
  } finally {
    rmSync(part, { force: true });
    rmSync(tmpOut, { force: true });
  }
}

const queue = styles.map((s) => s.slug);
async function worker() {
  while (queue.length > 0) {
    const slug = queue.shift();
    if (slug) await one(slug);
  }
}

await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

const total = styles.reduce((n, s) => {
  const f = join(CLIPS, s.slug + '.mp4');
  return n + (existsSync(f) ? statSync(f).size : 0);
}, 0);

console.log('');
console.log(`done=${done} skipped=${skipped} failed=${failed.length} in ${Math.round((Date.now() - t0) / 1000)}s`);
console.log(`clips on disk: ${styles.filter((s) => existsSync(join(CLIPS, s.slug + '.mp4'))).length}/${styles.length}  total ${(total / 1048576).toFixed(1)} MB`);
if (failed.length) console.log('failed: ' + failed.join(', '));
