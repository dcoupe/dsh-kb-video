/**
 * 封面与预览片的宿主静态路由。
 *
 * 客户端是浏览器里的 React，读不到磁盘，所以素材必须经由 HTTP 送出。
 * 路由前缀用 `/kb-video`，避开 `/api` 共享网关（那条有自己的鉴权与分发）。
 *
 *   /kb-video/cover/<slug>.jpg      Lemo-Opuscar 封面
 *   /kb-video/clip/<slug>.mp4       Lemo-Opuscar 预览片
 *   /kb-video/shotcover/<name>.jpg  video-shotcraft 封面帧
 *   /kb-video/shotclip/<name>.mp4   video-shotcraft 预览片
 */
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { ensureLibrary, loadShots, loadStyles } from './library.js';

export const COVER_PREFIX = '/kb-video';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** 四种资源：目录名、后缀、内容类型、是否视频。 */
const KINDS = [
  { key: 'cover', dir: 'covers', ext: '.jpg', type: 'image/jpeg', video: false, shot: false },
  { key: 'clip', dir: 'clips', ext: '.mp4', type: 'video/mp4', video: true, shot: false },
  { key: 'shotcover', dir: 'shotcovers', ext: '.jpg', type: 'image/jpeg', video: false, shot: true },
  { key: 'shotclip', dir: 'shotclips', ext: '.mp4', type: 'video/mp4', video: true, shot: true },
];

function notFound() {
  return new Response('not found', { status: 404 });
}

/** 解析单段 Range，返回 {start, end} 或 undefined。 */
function parseRange(header, size) {
  if (!header) return undefined;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (m === null) return undefined;
  const hasStart = m[1] !== '';
  const hasEnd = m[2] !== '';
  if (!hasStart && !hasEnd) return undefined;
  let start = hasStart ? Number(m[1]) : size - Number(m[2]);
  let end = hasStart && hasEnd ? Number(m[2]) : size - 1;
  start = Math.max(0, Math.min(start, size - 1));
  end = Math.max(start, Math.min(end, size - 1));
  return { start, end };
}

/**
 * 注册封面路由。
 *
 * 冷启动时插件可能先于 web 服务激活，`ctx.get('webServer')` 那时是 undefined——
 * 所以用 `ctx.inject(['webServer'], …)` 声明式地等到服务出现再挂路由，
 * 而不是在 apply 里一次性探测。没有 Web 的宿主里回调永远不跑，插件仍然可用。
 *
 * @returns 是否已安排注册（不代表路由此刻已在）
 */
export function registerCoverRoute(ctx, config) {
  let knownStyles;
  let knownShots;
  const isKnownStyle = (slug) => {
    if (knownStyles === undefined) knownStyles = new Set(loadStyles().map((s) => s.slug));
    return knownStyles.has(slug);
  };
  const isKnownShot = (name) => {
    if (knownShots === undefined) {
      knownShots = new Set();
      try {
        for (const card of loadShots().cards || []) {
          for (const s of card.styles || []) if (s.media) knownShots.add(s.media);
        }
      } catch {
        /* 没有 shotcraft 目录时保持空集 */
      }
    }
    return knownShots.has(name);
  };

  const resource = async (request) => {
    let path;
    try {
      path = new URL(request.url, 'http://localhost').pathname;
    } catch {
      return notFound();
    }

    // 两个前缀都认：新前缀与 0.2.0 之前的旧前缀（兼容已缓存的旧客户端）
    let matched;
    for (const pre of [COVER_PREFIX, '/lemo-opuscar']) {
      for (const k of KINDS) {
        const full = `${pre}/${k.key}/`;
        if (path.startsWith(full)) {
          matched = { kind: k, name: path.slice(full.length) };
          break;
        }
      }
      if (matched !== undefined) break;
    }
    if (matched === undefined) return notFound();

    const kind = matched.kind;
    const name = matched.name;
    if (!name.endsWith(kind.ext)) return notFound();
    const slug = name.slice(0, -kind.ext.length);
    if (!SLUG_RE.test(slug)) return notFound();
    if (kind.shot ? !isKnownShot(slug) : !isKnownStyle(slug)) return notFound();

    let body;
    let etag;
    try {
      const home = ensureLibrary(config);
      const file = join(home, kind.dir, `${slug}${kind.ext}`);
      const info = await stat(file);
      if (!info.isFile()) return notFound();
      // 文件大小 + 修改时间作为版本：重切过的片段会让缓存立刻失效
      etag = `"${info.size.toString(16)}-${Math.round(info.mtimeMs).toString(36)}"`;
      if (request.headers.get('if-none-match') === etag) {
        return new Response(null, { status: 304, headers: { etag } });
      }
      body = await readFile(file);
    } catch {
      return notFound();
    }

    const size = body.byteLength;
    const base = {
      'content-type': kind.type,
      'accept-ranges': 'bytes',
      // 每次都回来问一句：本地服务，304 只花几百字节，换来「改了就生效」
      'cache-control': 'no-cache',
      etag,
    };

    // 视频播放器会发 Range 请求；照单切一段回去，拖动/起播才顺
    if (kind.video) {
      const range = parseRange(request.headers.get('range'), size);
      if (range !== undefined) {
        const slice = body.subarray(range.start, range.end + 1);
        return new Response(slice, {
          status: 206,
          headers: {
            ...base,
            'content-length': String(slice.byteLength),
            'content-range': `bytes ${range.start}-${range.end}/${size}`,
          },
        });
      }
    }

    return new Response(body, {
      status: 200,
      headers: { ...base, 'content-length': String(size) },
    });
  };

  const route = { kind: 'prefix', path: COVER_PREFIX, resource };

  /**
   * 0.2.0 把前缀从 `/lemo-opuscar` 改成了 `/kb-video`。
   * 页面里如果还挂着改名前的客户端模块，它拼的是旧前缀——保留一条别名，
   * 让新旧两种客户端都能取到素材，不至于因为一次改名把封面全打掉。
   */
  const legacyRoute = { kind: 'prefix', path: '/lemo-opuscar', resource };

  /** 绑定到某个已有 webServer 的上下文上。 */
  const mount = (scoped) => {
    scoped.effect(() => scoped.webServer.register(route));
    scoped.effect(() => scoped.webServer.register(legacyRoute));
  };

  if (typeof ctx.inject === 'function') {
    // 服务在就立即跑；不在就等它出现（Web 宿主冷启动的常态）
    ctx.effect(() => ctx.inject(['webServer'], (scoped) => mount(scoped)));
    return true;
  }

  const webServer = typeof ctx.get === 'function' ? ctx.get('webServer') : undefined;
  if (webServer === undefined || webServer === null) return false;
  mount({ effect: (fn) => ctx.effect(fn), webServer });
  return true;
}
