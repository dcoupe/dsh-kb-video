#!/usr/bin/env node
/**
 * dsh-kb-video 命令行（`node "$LIB/lemo.mjs" …`）。
 *
 *   lib                       保证库就位，打印 LIB=<路径>
 *   env [--json]              环境自检（只读）
 *   setup [--voice] [--music] 安装渲染依赖（npm / Chromium / venv）
 *   styles [--json]           列出全部风格
 *   style <slug>              打印某个风格的 STYLE.md
 *   demo <slug>               从上游固定提交取该风格的 demo 源码（只作技术参考）
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  UPSTREAM, ensureLibrary, loadStyles, readMarkerInfo, styleDocPath,
} from './library.js';
import { checkEnvironment, installDeps, writeEnvFile } from './setup.js';

const argv = process.argv.slice(2);
const command = argv[0] ?? 'lib';
const rest = argv.slice(1);
const flags = new Set(rest.filter((a) => a.startsWith('--')));
const positional = rest.filter((a) => !a.startsWith('--'));
const config = {};

function fail(message) {
  process.stderr.write(`${message}\n`);
  process.exit(1);
}

function out(line = '') {
  process.stdout.write(`${line}\n`);
}

function gitOk() {
  const r = spawnSync('git', ['--version'], { encoding: 'utf8', windowsHide: true });
  return (r.stdout ?? '').toLowerCase().includes('git version');
}

function cmdLib() {
  out(`LIB=${ensureLibrary(config)}`);
}

function cmdEnv() {
  const home = ensureLibrary(config);
  const env = checkEnvironment(home);
  if (flags.has('--json')) {
    out(JSON.stringify(env, null, 2));
    return;
  }
  const mark = (ok) => (ok ? '✓' : '✗');
  const py = env.python.found
    ? (env.python.command === 'uv' ? `uv ${env.python.version}` : `python ${env.python.version}`)
    : 'missing';
  out(`LIB=${home}`);
  out(`packages: core ${mark(env.deps.core)} · node ${mark(env.deps.nodeModules)} · venv ${mark(env.deps.venv)}`);
  out(`${mark(env.node.ok)} node ${env.node.version}`);
  out(`${mark(env.ffmpeg.ok)} ffmpeg ${env.ffmpeg.version ?? 'missing'}${env.ffmpeg.ok ? '' : '（需要 7+）'}`);
  out(`${mark(env.python.found)} ${py}`);
  out(`${mark(env.sh.found)} sh ${env.sh.path ?? 'missing'}`);
  if (env.missing.length > 0) out(`! missing: ${env.missing.join(', ')}`);
  if (!env.deps.core) out('! 依赖未装齐：node "$LIB/lemo.mjs" setup');
}

function cmdSetup() {
  const home = ensureLibrary(config);
  out(`LIB=${home}`);
  const result = installDeps(home, {
    voice: flags.has('--voice'),
    music: flags.has('--music'),
    log: (line) => out(line),
  });
  out('');
  out(`packages: core ${result.env.deps.core ? '✓' : '✗'}`);
  if (result.env.missing.length > 0) out(`! missing system tools: ${result.env.missing.join(', ')}`);
  out(`LIB=${home}`);
  if (!result.env.deps.core) process.exit(1);
}

function cmdStyles() {
  const styles = loadStyles();
  if (flags.has('--json')) {
    out(JSON.stringify(styles, null, 2));
    return;
  }
  const groups = new Map();
  for (const style of styles) {
    if (!groups.has(style.categoryCn)) groups.set(style.categoryCn, []);
    groups.get(style.categoryCn).push(style);
  }
  out(`全部 ${styles.length} 个风格 · ${groups.size} 类`);
  for (const [cn, list] of groups) {
    out('');
    out(`**${cn} ${list[0].categoryEn}**（${list.length}）`);
    for (const style of list) {
      const dur = typeof style.dur === 'number' && style.dur > 0 ? ` ${style.dur}s` : '';
      out(`- \`${style.slug}\` · ${style.cn} ${style.en} — 《${style.film}》${dur}`);
    }
  }
}

function cmdStyle() {
  const home = ensureLibrary(config);
  const slug = positional[0];
  if (slug === undefined) fail('用法: node "$LIB/lemo.mjs" style <slug>');
  const file = styleDocPath(home, slug);
  if (file === undefined) fail(`没有这个风格: ${slug}\n用 node "$LIB/lemo.mjs" styles 查看全部`);
  out(readFileSync(file, 'utf8'));
}

function cmdDemo() {
  const home = ensureLibrary(config);
  const slug = positional[0];
  if (slug === undefined) fail('用法: node "$LIB/lemo.mjs" demo <slug>');
  if (!loadStyles().some((s) => s.slug === slug)) fail(`没有这个风格: ${slug}`);
  const target = join(home, 'styles', slug, 'demo');
  if (existsSync(target)) {
    out(`已存在: ${target}`);
    return;
  }
  if (!gitOk()) fail('取 demo 源码需要 git');

  const work = join(tmpdir(), `lemo-demo-${slug}-${process.pid}-${Date.now()}`);
  mkdirSync(work, { recursive: true });
  const clone = spawnSync(
    'git',
    ['clone', '--quiet', '--filter=blob:none', '--no-checkout', UPSTREAM.repo, work],
    { encoding: 'utf8', windowsHide: true },
  );
  if (clone.status !== 0) {
    rmSync(work, { recursive: true, force: true });
    fail(`克隆失败（离线？）：${(clone.stderr ?? '').trim()}`);
  }
  const checkout = spawnSync(
    'git',
    ['-C', work, 'checkout', '--quiet', UPSTREAM.commit, '--', `styles/${slug}/demo`, `styles/${slug}/poster.jpg`],
    { encoding: 'utf8', windowsHide: true },
  );
  if (checkout.status !== 0) {
    rmSync(work, { recursive: true, force: true });
    fail(`取 ${slug} 的 demo 失败：${(checkout.stderr ?? '').trim()}`);
  }
  cpSync(join(work, 'styles', slug, 'demo'), target, { recursive: true });
  const poster = join(work, 'styles', slug, 'poster.jpg');
  if (existsSync(poster)) cpSync(poster, join(home, 'styles', slug, 'poster.jpg'));
  rmSync(work, { recursive: true, force: true });
  out(`demo 源码: ${target}`);
  out('只用来学技术（引擎、绑定、着色器），不要照抄它的故事、分镜与时间轴。');
}

const COMMANDS = {
  lib: cmdLib,
  env: cmdEnv,
  setup: cmdSetup,
  styles: cmdStyles,
  style: cmdStyle,
  demo: cmdDemo,
};

const run = COMMANDS[command];
if (run === undefined) {
  fail([
    'dsh-kb-video',
    '  node "$LIB/lemo.mjs" lib                     保证库就位，打印 LIB=<路径>',
    '  node "$LIB/lemo.mjs" env [--json]            环境自检',
    '  node "$LIB/lemo.mjs" setup [--voice] [--music]  安装依赖',
    '  node "$LIB/lemo.mjs" styles [--json]         列出全部风格',
    '  node "$LIB/lemo.mjs" style <slug>            打印 STYLE.md',
    '  node "$LIB/lemo.mjs" demo <slug>             取 demo 源码（参考用）',
  ].join('\n'));
}

run();

// 顺手记下解析后的工具绝对路径，技能与后续脚本可直接读，不必猜 PATH
try {
  const home = ensureLibrary(config);
  writeEnvFile(home);
} catch {
  /* 环境不全时不影响命令本身的输出 */
}

// 说明：readMarkerInfo 供排障时使用（node -e "…"），此处仅保持导出可见。
void readMarkerInfo;
