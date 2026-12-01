/**
 * 从 lib/styles.json + tools/client.template.js 生成 client.js。
 * 风格数据变化后跑一次即可：
 *   node tools/build-client.mjs
 */
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = dirname(HERE);

/** 预览片目录的签名（数量 + 总字节）：片段重切后 URL 自动变，浏览器缓存随即失效。 */
function dirVersion(name, ext = '.mp4') {
  const dir = join(PKG, 'library', name);
  try {
    const files = readdirSync(dir).filter((n) => n.endsWith(ext));
    let bytes = 0;
    for (const f of files) bytes += statSync(join(dir, f)).size;
    return files.length + '-' + bytes.toString(36);
  } catch {
    return '0';
  }
}

/** video-shotcraft 的卡片目录；缺失时给空表，面板照常工作。 */
function loadShotCards() {
  try {
    const doc = JSON.parse(readFileSync(join(PKG, 'lib', 'shotcraft.json'), 'utf8'));
    return {
      categories: doc.categories || {},
      cards: (doc.cards || []).map((c) => ({
        name: c.name,
        summary: c.summary,
        use: c.use,
        duration: c.duration,
        energy: c.energy,
        intention: c.intention,
        cat: c.category,
        source: c.source,
        styles: (c.styles || []).map((s) => s.media).filter(Boolean),
      })),
    };
  } catch {
    return { categories: {}, cards: [] };
  }
}

const rows = JSON.parse(readFileSync(join(PKG, 'lib', 'styles.json'), 'utf8').replace(/^\uFEFF/, ''));

const slim = rows.map((s) => ({
  slug: s.slug,
  num: String(s.num || ''),
  cn: s.cn,
  en: s.en,
  cat: s.categoryCn,
  catEn: s.categoryEn,
  film: s.film,
  line: s.lineCn || s.line,
  uses: s.uses || [],
  dur: s.dur || 0,
  lic: s.lic,
}));

const template = readFileSync(join(HERE, 'client.template.js'), 'utf8');
for (const marker of ['__STYLES__', '__CLIPVER__', '__COVERVER__', '__SHOTS__', '__SHOTVER__', '__SHOTCOVERVER__']) {
  if (!template.includes(marker)) throw new Error('模板里没有 ' + marker + ' 占位符');
}

const clipVer = dirVersion('clips');
const shotVer = dirVersion('shotclips');
const coverVer = dirVersion('covers', '.jpg');
const shotCoverVer = dirVersion('shotcovers', '.jpg');
const shots = loadShotCards();

const out = template
  .replace('__STYLES__', JSON.stringify(slim))
  .replace('__CLIPVER__', clipVer)
  .replace('__COVERVER__', coverVer)
  .replace('__SHOTVER__', shotVer)
  .replace('__SHOTCOVERVER__', shotCoverVer)
  .replace('__SHOTS__', JSON.stringify(shots));
writeFileSync(join(PKG, 'client.js'), out, 'utf8');

const cats = new Set(slim.map((s) => s.cat));
console.log(
  'client.js: ' + slim.length + ' styles/' + cats.size + ' stations, ' +
    shots.cards.length + ' shot cards/' + Object.keys(shots.categories).length + ' shot cats, ' +
    out.length + ' bytes, ' + slim.filter((s) => s.lic !== 'MIT').length + ' NC, ' +
    'clips ' + clipVer + ', shotclips ' + shotVer,
);
