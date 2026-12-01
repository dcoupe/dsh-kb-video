/**
 * 库定位与物料化。
 *
 * 包内 `library/` 是上游 Lemo-Opuscar 在 2.0.0 之前（MIT）的快照，逐字节原样。
 * 首次使用时整个复制到用户目录（默认 ~/lemo-opuscar-dsh），因为渲染工具要求
 * node_modules 与 .venv 落在库根目录下；包目录保持只读的干净分发物。
 *
 * 这份代码在两种位置都要能跑：
 *   - 包内     <pkg>/lib/… ，库快照在 <pkg>/library/
 *   - 物料化后 <home>/lib/…，库根就是 <home>
 * 用「父目录本身是不是库」来区分，避免两套常量。
 */
import {
  cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 本模块所在目录（<pkg>/lib 或 <home>/lib）。 */
const HERE = dirname(fileURLToPath(import.meta.url));
/** 上一级（<pkg> 或 <home>）。 */
const PARENT = dirname(HERE);

/** 上游快照对应的提交（2.0.0 之前最后一个版本，整仓 MIT）。 */
export const UPSTREAM = Object.freeze({
  repo: 'https://github.com/lemomo-ai/lemo-opuscar',
  commit: '8814b84c4e0f2c02884ea815eb43b67334aedeb1',
  licence: 'MIT',
  styles: 99,
});

const MARKER = '.lemo-dsh.json';
const LAUNCHER = `#!/usr/bin/env node
// dsh-kb-video 命令行入口；真正的逻辑在 ./lib/cli.js。
import('./lib/cli.js');
`;

/** 是否是一个可用的 Lemo-Opuscar 库。 */
export function isLibrary(dir) {
  return existsSync(join(dir, 'AGENTS.md')) && existsSync(join(dir, 'core', 'render', 'video.mjs'));
}

/** 已物料化：我们正跑在库根里。 */
const RUNNING_IN_HOME = isLibrary(PARENT);

/** 包根目录（物料化后即库根）。 */
export const PKG_DIR = PARENT;

/** 包内随分发的库快照；物料化后就是自身。 */
export const BUNDLED_LIB = RUNNING_IN_HOME ? PARENT : join(PARENT, 'library');

function packageVersion() {
  if (RUNNING_IN_HOME) return undefined;
  try {
    return JSON.parse(readFileSync(join(PARENT, 'package.json'), 'utf8')).version;
  } catch {
    return undefined;
  }
}

function nonEmptyString(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/** 库根目录：plugin config home > LEMO_DSH_HOME > ~/lemo-opuscar-dsh。 */
export function resolveHome(config = {}) {
  const configured = nonEmptyString(config?.home);
  if (configured !== undefined) return configured;
  const fromEnv = nonEmptyString(process.env.LEMO_DSH_HOME);
  if (fromEnv !== undefined) return fromEnv;
  return join(homedir(), 'lemo-opuscar-dsh');
}

function dirHasEntries(dir) {
  try {
    return readdirSync(dir).length > 0;
  } catch {
    return false;
  }
}

/**
 * 复制时跳过运行期产物（node_modules / .venv / .git）。
 *
 * 只看**相对源根**的路径：发布后包自己就住在 `node_modules/` 里，
 * 用绝对路径判断会把整个源目录判掉，结果一个文件都复制不出来。
 */
function skipRuntimeArtefacts(root) {
  return (src) => {
    let rel = '';
    try {
      rel = relative(root, src);
    } catch {
      return true;
    }
    return !/(^|[\\/])(node_modules|\.venv|\.git)([\\/]|$)/.test(rel);
  };
}

function readMarker(home) {
  try {
    return JSON.parse(readFileSync(join(home, MARKER), 'utf8'));
  } catch {
    return undefined;
  }
}

/** 把 CLI 与索引刷新到库里，让 `node "$LIB/lemo.mjs" …` 始终可用且与插件同版本。 */
function refreshRuntime(home) {
  const dst = join(home, 'lib');
  rmSync(dst, { recursive: true, force: true });
  cpSync(HERE, dst, { recursive: true });
  writeFileSync(join(home, 'lemo.mjs'), LAUNCHER, 'utf8');
}

/**
 * 封面缩略图与本地预览片随包分发，但首次物料化之后新增/更新的文件不会被整包复制带上。
 * 以「文件数 + 总字节」为签名：不一致就整目录重拷，所以重切过的片段也会同步过来。
 */
function dirSignature(dir, ext) {
  let names;
  try {
    names = readdirSync(dir).filter((n) => n.endsWith(ext));
  } catch {
    return undefined;
  }
  let bytes = 0;
  for (const n of names) {
    try {
      bytes += statSync(join(dir, n)).size;
    } catch {
      /* 读不到就不计入 */
    }
  }
  return `${names.length}:${bytes}`;
}

function syncAssetDir(home, name, ext) {
  const src = join(BUNDLED_LIB, name);
  if (!existsSync(src)) return;
  const want = dirSignature(src, ext);
  if (want === undefined || want.startsWith('0:')) return;
  const dst = join(home, name);
  if (dirSignature(dst, ext) === want) return;
  rmSync(dst, { recursive: true, force: true });
  cpSync(src, dst, { recursive: true });
}

/** 递归统计目录里的文件数与总字节，用作同步签名。 */
function treeSignature(dir) {
  if (!existsSync(dir)) return undefined;
  let count = 0;
  let bytes = 0;
  const walk = (d) => {
    let items;
    try {
      items = readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const it of items) {
      const p = join(d, it.name);
      if (it.isDirectory()) walk(p);
      else {
        count += 1;
        try {
          bytes += statSync(p).size;
        } catch {
          /* 读不到就跳过 */
        }
      }
    }
  };
  walk(dir);
  return `${count}:${bytes}`;
}

/** 整棵目录同步（用于 shotcraft 的配方 markdown）。 */
function syncTree(home, name) {
  const src = join(BUNDLED_LIB, name);
  if (!existsSync(src)) return;
  const want = treeSignature(src);
  if (want === undefined || want.startsWith('0:')) return;
  const dst = join(home, name);
  if (treeSignature(dst) === want) return;
  rmSync(dst, { recursive: true, force: true });
  cpSync(src, dst, { recursive: true });
}

/** 封面与预览片一起补齐。 */
function syncAssets(home) {
  syncAssetDir(home, 'covers', '.jpg');
  syncAssetDir(home, 'clips', '.mp4');
  syncAssetDir(home, 'shotcovers', '.jpg');
  syncAssetDir(home, 'shotclips', '.mp4');
  syncTree(home, 'shotcraft');
}

function markerIsCurrent(home, version) {
  const marker = readMarker(home);
  if (marker === undefined) return false;
  if (version !== undefined && marker.pluginVersion !== version) return false;
  if (marker.sourceStamp !== undefined && marker.sourceStamp !== sourceStamp()) return false;
  return existsSync(join(home, 'lemo.mjs')) && existsSync(join(home, 'lib', 'cli.js'));
}

/** 包内 lib/ 的指纹：文件名 + 大小 + 修改时间。改了代码就会不匹配，触发刷新。 */
function sourceStamp() {
  try {
    return readdirSync(HERE)
      .filter((name) => name.endsWith('.js') || name.endsWith('.json'))
      .sort()
      .map((name) => {
        const st = statSync(join(HERE, name));
        return `${name}:${st.size}:${Math.round(st.mtimeMs)}`;
      })
      .join('|');
  } catch {
    return undefined;
  }
}

/**
 * 保证库就位并返回其绝对路径。幂等。
 * 目标目录被别的东西占着时抛出可读错误，而不是覆盖。
 */
export function ensureLibrary(config = {}) {
  if (RUNNING_IN_HOME) return PARENT;

  const home = resolveHome(config);
  const version = packageVersion();

  if (isLibrary(home)) {
    if (!markerIsCurrent(home, version)) {
      refreshRuntime(home);
      writeMarker(home, version);
    }
    syncAssets(home);
    return home;
  }

  if (dirHasEntries(home)) {
    throw new Error(
      `${home} 已存在但不是 Lemo-Opuscar 库。请改插件的 home 配置，或把环境变量 LEMO_DSH_HOME 指向别的目录。`,
    );
  }

  mkdirSync(home, { recursive: true });
  cpSync(BUNDLED_LIB, home, { recursive: true, filter: skipRuntimeArtefacts(BUNDLED_LIB) });
  if (!isLibrary(home)) {
    throw new Error(`库复制失败：${home} 里没有 AGENTS.md / core/render，包内快照可能不完整。`);
  }
  refreshRuntime(home);
  syncAssets(home);
  writeMarker(home, version);
  return home;
}

function writeMarker(home, version) {
  writeFileSync(
    join(home, MARKER),
    `${JSON.stringify({
      from: 'dsh-kb-video',
      pluginVersion: version ?? null,
      sourceStamp: sourceStamp() ?? null,
      upstreamRepo: UPSTREAM.repo,
      upstreamCommit: UPSTREAM.commit,
      licence: UPSTREAM.licence,
      styles: countStyles(home),
      materializedAt: new Date().toISOString(),
    }, null, 2)}\n`,
    'utf8',
  );
}

/** 读取物料化标记（没有则返回 undefined）。 */
export function readMarkerInfo(home) {
  return readMarker(home);
}

/** 风格索引（构建期从每个风格的 style.json 生成，随 lib/ 一起分发）。 */
export function loadStyles() {
  const parsed = JSON.parse(readFileSync(join(HERE, 'styles.json'), 'utf8'));
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * video-shotcraft 的镜头卡片目录（构建期抓取生成，随 lib/ 分发）。
 * 缺少该文件时返回空目录，插件其余部分照常工作。
 */
export function loadShots() {
  try {
    const parsed = JSON.parse(readFileSync(join(HERE, 'shotcraft.json'), 'utf8'));
    return { ...parsed, cards: Array.isArray(parsed.cards) ? parsed.cards : [] };
  } catch {
    return { cards: [], categories: {}, counts: { cards: 0, styles: 0 } };
  }
}

function countStyles(home) {
  const dir = join(home, 'styles');
  let n = 0;
  for (const name of readdirSync(dir)) {
    if (name === '_template') continue;
    try {
      if (statSync(join(dir, name, 'STYLE.md')).isFile()) n += 1;
    } catch {
      /* 不是风格目录 */
    }
  }
  return n;
}

/**
 * 单个风格 STYLE.md 的绝对路径；未知 slug 返回 undefined。
 * 只认索引里的 slug，避免借路径跳出库目录。
 */
export function styleDocPath(home, slug) {
  if (!loadStyles().some((s) => s.slug === slug)) return undefined;
  const file = join(home, 'styles', slug, 'STYLE.md');
  return existsSync(file) ? file : undefined;
}
