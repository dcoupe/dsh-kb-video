/**
 * 把 video-shotcraft 的镜头卡片接进来。
 *
 * 素材来源：https://vincentwei1021.github.io/video-shotcraft/（Apache-2.0，作者 Vincent Wei）
 *   - gallery/api/library.json   124 张卡片的完整元数据（中文摘要/用途/时长/能量/意图）
 *   - references/shots/<类>/*.md 每张卡片的配方正文（给 agent 读）
 *   - media/<name>.mp4           150 段动作预览（Pages 上，约 2MB/段）
 *
 * 产物（都在插件包里）：
 *   library/shotcraft/shots/**     配方 markdown（原样）
 *   library/shotcovers/<name>.jpg  480×270 封面帧
 *   library/shotclips/<name>.mp4   480p 短预览片
 *   lib/shotcraft.json             面板用的卡片目录
 *
 *   node tools/fetch-shotcraft.mjs [--concurrency 5]
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = dirname(HERE);
const SRC = 'C:\\Users\\duan\\Desktop\\DSH\\build\\shotcraft';
const SITE = 'https://vincentwei1021.github.io/video-shotcraft/media/';

const argv = process.argv.slice(2);
const ci = argv.indexOf('--concurrency');
const CONCURRENCY = ci >= 0 ? Number(argv[ci + 1]) : 5;

const OUT_SHOTS = join(PKG, 'library', 'shotcraft', 'shots');
const OUT_COVERS = join(PKG, 'library', 'shotcovers');
const OUT_CLIPS = join(PKG, 'library', 'shotclips');
const OUT_JSON = join(PKG, 'lib', 'shotcraft.json');
const tmp = join(tmpdir(), 'shotcraft-media');
mkdirSync(tmp, { recursive: true });
for (const d of [OUT_SHOTS, OUT_COVERS, OUT_CLIPS]) mkdirSync(d, { recursive: true });

/* ---------------------------------------------------------------- 1. 元数据 */

const lib = JSON.parse(readFileSync(join(SRC, 'gallery', 'api', 'library.json'), 'utf8'));

/** 卡片里每个 style 的媒体名（去掉 ./media/ 前缀和 ?v= 查询）。 */
function mediaName(url) {
  const m = /\/media\/([^/?]+)\.mp4/.exec(url || '');
  return m ? m[1] : undefined;
}

const cards = lib.cards.map((c) => ({
  name: c.name,
  summary: c.summary || '',
  use: c.use || '',
  duration: c.duration || '',
  energy: c.energy || '',
  intention: c.intention || '',
  category: c.category || '',
  tags: c.tags || [],
  source: c.source || '',
  styles: (c.styles || []).map((s) => ({ key: s.key, label: s.label, media: mediaName(s.media && s.media.url) })).filter((s) => s.media),
}));

const mediaNames = [...new Set(cards.flatMap((c) => c.styles.map((s) => s.media)))];

/* ---------------------------------------------------------------- 2. 配方 md */

let copied = 0;
for (const cat of readdirSync(join(SRC, 'references', 'shots'), { withFileTypes: true })) {
  if (!cat.isDirectory()) continue;
  const dstDir = join(OUT_SHOTS, cat.name);
  mkdirSync(dstDir, { recursive: true });
  for (const f of readdirSync(join(SRC, 'references', 'shots', cat.name))) {
    if (!f.endsWith('.md')) continue;
    copyFileSync(join(SRC, 'references', 'shots', cat.name, f), join(dstDir, f));
    copied += 1;
  }
}
copyFileSync(join(SRC, 'references', 'shots', 'ATTRIBUTION.md'), join(OUT_SHOTS, 'ATTRIBUTION.md'));
console.log(`配方 markdown: ${copied} 篇 + ATTRIBUTION.md`);

/* ---------------------------------------------------------------- 3. 媒体 */

const style = (s) => `{"summary":"${(s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"}`;
void style;

async function fetchOne(name) {
  const clip = join(OUT_CLIPS, name + '.mp4');
  const cover = join(OUT_COVERS, name + '.jpg');
  if (existsSync(clip) && existsSync(cover) && statSync(clip).size > 2000) return 'skip';

  const src = join(tmp, name + '.src.mp4');
  if (!existsSync(src) || statSync(src).size < 2000) {
    const res = await fetch(SITE + name + '.mp4');
    if (!res.ok) throw new Error('http ' + res.status);
    writeFileSync(src, Buffer.from(await res.arrayBuffer()));
  }

  // 封面帧
  if (!existsSync(cover)) {
    const pf = spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', '0.4', '-i', src, '-frames:v', '1',
      '-vf', 'scale=480:-2:flags=lanczos', '-q:v', '4', cover], { encoding: 'utf8' });
    if (pf.status !== 0) throw new Error('poster: ' + (pf.stderr || '').split('\n')[0]);
  }

  // 短预览片：最多 5 秒、480p、无音轨
  if (!existsSync(clip)) {
    const tmpOut = join(tmp, name + '.out.mp4');
    const cf = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', src, '-t', '5', '-an',
      '-vf', 'scale=480:-2:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '31',
      '-pix_fmt', 'yuv420p', '-movflags', '+faststart', tmpOut], { encoding: 'utf8' });
    if (cf.status !== 0 || !existsSync(tmpOut)) throw new Error('clip: ' + (cf.stderr || '').split('\n')[0]);
    renameSync(tmpOut, clip);
  }
  rmSync(src, { force: true });
  return 'ok';
}

console.log(`媒体: ${mediaNames.length} 段，并发 ${CONCURRENCY}`);
const queue = [...mediaNames];
let ok = 0;
let skip = 0;
const failed = [];
const t0 = Date.now();

async function worker() {
  while (queue.length > 0) {
    const name = queue.shift();
    if (!name) continue;
    try {
      const r = await fetchOne(name);
      if (r === 'ok') {
        ok += 1;
        if (ok % 10 === 0) console.log(`  ... ${ok} 段，已用 ${Math.round((Date.now() - t0) / 1000)}s`);
      } else skip += 1;
    } catch (e) {
      failed.push(name + ': ' + e.message);
      console.log('  FAIL ' + name + ' ' + e.message);
    }
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

/* ---------------------------------------------------------------- 4. 目录 */

const payload = {
  source: {
    repo: 'https://github.com/Vincentwei1021/video-shotcraft',
    site: 'https://vincentwei1021.github.io/video-shotcraft/',
    license: 'Apache-2.0',
    author: 'Vincent Wei',
    revision: lib.revision || '',
    generatedAt: lib.generatedAt || '',
  },
  categories: lib.categories || {},
  counts: { cards: cards.length, styles: mediaNames.length },
  cards,
};
writeFileSync(OUT_JSON, JSON.stringify(payload, null, 1), 'utf8');

const coverCount = readdirSync(OUT_COVERS).filter((n) => n.endsWith('.jpg')).length;
const clipCount = readdirSync(OUT_CLIPS).filter((n) => n.endsWith('.mp4')).length;
const bytes = (d) => readdirSync(d).reduce((n, f) => n + statSync(join(d, f)).size, 0);

console.log('');
console.log(`下载/转码: ok=${ok} skip=${skip} failed=${failed.length} in ${Math.round((Date.now() - t0) / 1000)}s`);
console.log(`封面 ${coverCount} 张 ${(bytes(OUT_COVERS) / 1048576).toFixed(1)} MB`);
console.log(`短片 ${clipCount} 段 ${(bytes(OUT_CLIPS) / 1048576).toFixed(1)} MB`);
console.log(`目录 ${OUT_JSON}`);
if (failed.length) console.log('failed: ' + failed.slice(0, 10).join(' | '));
