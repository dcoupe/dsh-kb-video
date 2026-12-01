/**
 * Host 工具：风格目录与环境自检。
 *
 * 刻意只留两个：列风格是最高频的第一步；环境自检能避免 agent 靠猜
 * ffmpeg / Python 版本。渲染、安装这类长任务交给 CLI，工具保持秒级返回。
 */
import { join } from 'node:path';
import { checkEnvironment, venvPython } from './setup.js';
import { ensureLibrary, loadStyles, resolveHome } from './library.js';

function text(value) {
  return [{ type: 'text', text: value }];
}

function schemaObject(properties, required = []) {
  return {
    type: 'object',
    properties,
    additionalProperties: false,
    ...(required.length > 0 ? { required } : {}),
  };
}

function categories(styles) {
  const seen = new Map();
  for (const style of styles) {
    if (!seen.has(style.categoryCn)) seen.set(style.categoryCn, style.categoryEn);
  }
  return [...seen.entries()].map(([cn, en]) => ({ cn, en }));
}

function matchStyle(style, query) {
  if (query === undefined || query === '') return true;
  const needle = query.toLowerCase();
  return [style.slug, style.en, style.cn, style.categoryEn, style.categoryCn, style.film, style.line, style.lineCn]
    .filter((v) => typeof v === 'string')
    .some((v) => v.toLowerCase().includes(needle));
}

function renderList(styles, lang) {
  if (styles.length === 0) return text('没有匹配的风格。用 lemo_styles 不带参数看全部。');
  const groups = new Map();
  for (const style of styles) {
    if (!groups.has(style.categoryCn)) groups.set(style.categoryCn, []);
    groups.get(style.categoryCn).push(style);
  }
  const lines = [`共 ${styles.length} 个风格：`];
  for (const [cn, list] of groups) {
    lines.push('', `**${list[0].categoryCn} ${list[0].categoryEn}**`);
    for (const style of list) {
      const name = lang === 'en' ? style.en : `${style.cn} ${style.en}`;
      lines.push(`- \`${style.slug}\` · ${name} — ${style.film}${style.by ? `（${style.by}）` : ''}`);
    }
  }
  lines.push('', '完整读法：`<LIB>/styles/<slug>/STYLE.md`（用 lemo_env 拿 LIB 路径）。');
  return text(lines.join('\n'));
}

export function stylesTool(config) {
  const all = loadStyles();
  const categoryList = categories(all);
  return {
    name: 'lemo_styles',
    description:
      '列出 Lemo-Opuscar 代码影片风格库（99 个风格，15 类），可按关键词或类别过滤。'
      + '用户想做视频/短片/动画/科普但没指定风格时先用它挑选；返回 slug、中英文名、样片名与所属类别。'
      + '面板第二个页签的 124 张 video-shotcraft 镜头配方在 <库根>/shotcraft/shots/<类别>/ 下，可直接读。',
    parameters: schemaObject({
      query: {
        type: 'string',
        description: '关键词，匹配 slug、中英文名、类别、样片名与一句话梗概；省略则返回全部。',
      },
      category: {
        type: 'string',
        description: `只返回某一类。可选值：${categoryList.map((c) => c.cn).join('、')}。`,
      },
      lang: {
        type: 'string',
        enum: ['zh', 'en'],
        description: '风格名的显示语言，默认 zh（中文名在前）。',
      },
    }),
    output: {
      schema: {
        type: 'object',
        properties: {
          total: { type: 'number' },
          lang: { type: 'string' },
          styles: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                slug: { type: 'string' },
                en: { type: 'string' },
                cn: { type: 'string' },
                categoryCn: { type: 'string' },
                categoryEn: { type: 'string' },
                film: { type: 'string' },
                line: { type: 'string' },
                dur: { type: 'number' },
              },
              additionalProperties: true,
            },
          },
        },
        additionalProperties: true,
      },
      render: (_args, value) => renderList(value.styles ?? [], value.lang),
    },
    async execute(args) {
      const query = typeof args?.query === 'string' ? args.query.trim() : '';
      const category = typeof args?.category === 'string' ? args.category.trim() : '';
      const lang = args?.lang === 'en' ? 'en' : 'zh';
      let picked = all.filter((style) => matchStyle(style, query));
      if (category !== '') {
        const needle = category.toLowerCase();
        picked = picked.filter(
          (style) => style.categoryCn.toLowerCase().includes(needle) || style.categoryEn.toLowerCase().includes(needle),
        );
      }
      return {
        total: picked.length,
        lang,
        styles: picked.map((style) => ({
          slug: style.slug,
          en: style.en,
          cn: style.cn,
          categoryCn: style.categoryCn,
          categoryEn: style.categoryEn,
          film: style.film,
          line: style.lineCn || style.line,
          dur: style.dur,
        })),
      };
    },
  };
}

function renderEnv(env) {
  const mark = (ok) => (ok ? '✓' : '✗');
  const py = env.python.found
    ? (env.python.command === 'uv' ? `uv ${env.python.version}` : `python ${env.python.version}`)
    : 'missing';
  const lines = [
    `库：${env.lib}`,
    `${mark(env.node.ok)} Node ${env.node.version}（需要 20+）`,
    `${mark(env.ffmpeg.ok)} ffmpeg ${env.ffmpeg.version ?? '未安装'}（需要 7+；6.x 会让 loudnorm 误判音频长度）`,
    `${mark(env.python.found)} ${py}（需要 3.11+ 或 uv）`,
    `${mark(env.sh.found)} sh ${env.sh.path ?? '未找到'}（Windows 装 Git for Windows；build.sh / mux.sh 需要）`,
    `${mark(env.deps.nodeModules)} Node 包（playwright-core + three）`,
    `${mark(env.deps.venv)} Python venv`,
  ];
  if (env.missing.length > 0) lines.push('', `缺系统工具：${env.missing.join('、')}`);
  if (!env.deps.core) {
    lines.push('', '依赖未装齐。执行：', `node "${join(env.lib, 'lemo.mjs')}" setup`);
  } else {
    lines.push('', '环境可用，可以开始渲染。');
  }
  return text(lines.join('\n'));
}

export function envTool(config) {
  return {
    name: 'lemo_env',
    description:
      '检查 Lemo-Opuscar 渲染环境：Node / ffmpeg / Python / Git Bash 的版本是否达标，'
      + '以及库目录下的 node_modules 与 .venv 是否已安装。做片前先跑一次，返回库根目录绝对路径。',
    parameters: schemaObject({}),
    output: {
      schema: {
        type: 'object',
        properties: {
          lib: { type: 'string' },
          ready: { type: 'boolean' },
          missing: { type: 'array', items: { type: 'string' } },
        },
        additionalProperties: true,
      },
      render: (_args, value) => renderEnv(value),
    },
    async execute() {
      const home = ensureLibrary(config);
      const env = checkEnvironment(home);
      return { ...env, ready: env.missing.length === 0 && env.deps.core };
    },
  };
}

/** 供 CLI 复用：库根目录（会触发物料化）。 */
export function libraryPath(config = { home: resolveHome() }) {
  return ensureLibrary(config);
}

/** 供 CLI 复用：venv 的 python 绝对路径。 */
export function pythonPath(home) {
  return venvPython(home);
}
