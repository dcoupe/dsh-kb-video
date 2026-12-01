/**
 * 环境探测与依赖安装（跨平台，不依赖 Git Bash）。
 *
 * 渲染链路需要三样系统工具（Node 20+、ffmpeg 7+、Python 3.11+ 或 uv），
 * 以及库根目录下的 node_modules（playwright-core + three、Chromium 无头壳）
 * 与 .venv（numpy/scipy/soundfile/soxr/pillow/fonttools）。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const IS_WIN = process.platform === 'win32';

/** 环境变量文件：记录解析出的绝对路径，供技能与脚本复用，避免依赖 PATH。 */
export const ENV_FILE = '.lemo-dsh-env.json';

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    windowsHide: true,
    maxBuffer: 32 * 1024 * 1024,
    ...options,
  });
  return {
    ok: result.status === 0 && result.error === undefined,
    status: result.status,
    stdout: (result.stdout ?? '').toString(),
    stderr: (result.stderr ?? '').toString(),
    error: result.error,
  };
}

/** Windows 上 npm 是 .cmd，必须经 shell 启动。 */
function runNpm(args, cwd, env) {
  return run(IS_WIN ? 'npm.cmd' : 'npm', args, { cwd, shell: IS_WIN, env });
}

function firstLine(text) {
  return text.split(/\r?\n/).find((line) => line.trim() !== '') ?? '';
}

function majorOf(version) {
  const m = /(\d+)/.exec(version);
  return m === null ? undefined : Number(m[1]);
}

/** Node 版本（当前进程即宿主 Node）。 */
function probeNode() {
  const version = process.versions.node;
  const major = majorOf(version);
  return { version, path: process.execPath, ok: major !== undefined && major >= 20 };
}

/** ffmpeg 版本；6.x 会在 loudnorm 上误报音频长度，故要求 7+。 */
function probeFfmpeg() {
  const r = run(IS_WIN ? 'ffmpeg.exe' : 'ffmpeg', ['-version']);
  if (!r.ok) return { found: false, version: undefined, ok: false };
  const line = firstLine(r.stdout);
  const m = /ffmpeg version n?(\d+)\.(\d+)/.exec(line);
  const major = m === null ? undefined : Number(m[1]);
  const short = m === null ? line.slice(0, 40) : `${m[1]}.${m[2]}`;
  return { found: true, version: short, major, ok: major !== undefined && major >= 7 };
}

function probeUv() {
  const r = run(IS_WIN ? 'uv.exe' : 'uv', ['--version']);
  const raw = r.ok ? firstLine(r.stdout) : undefined;
  const version = raw === undefined ? undefined : (/(\d+\.\d+\.\d+)/.exec(raw)?.[1] ?? raw);
  return { found: r.ok, version };
}

/** Git Bash 的 sh：上游 build.sh / mux.sh 需要它。 */
function probeSh() {
  const candidates = IS_WIN
    ? ['C:\\Program Files\\Git\\bin\\sh.exe', 'C:\\Program Files\\Git\\usr\\bin\\sh.exe']
    : ['/bin/sh', '/usr/bin/sh'];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return { found: true, path: candidate };
  }
  const r = run(IS_WIN ? 'sh.exe' : 'sh', ['-c', 'echo ok']);
  if (r.ok) return { found: true, path: 'sh' };
  return { found: false, path: undefined };
}

/** 找一个 >= 3.11 的系统 Python（uv 缺席时用）。 */
function probePython() {
  const names = IS_WIN
    ? ['python.exe', 'python3.exe', 'py.exe']
    : ['python3.13', 'python3.12', 'python3.11', 'python3', 'python'];
  for (const name of names) {
    const r = run(name, ['-c', 'import sys; print("%d.%d" % sys.version_info[:2]); sys.exit(0 if sys.version_info >= (3, 11) else 1)']);
    if (r.ok) return { found: true, command: name, version: firstLine(r.stdout) };
  }
  return { found: false, command: undefined, version: undefined };
}

/** venv 的 Python 绝对路径（Windows 在 Scripts/ 下）。 */
export function venvPython(home) {
  return IS_WIN ? join(home, '.venv', 'Scripts', 'python.exe') : join(home, '.venv', 'bin', 'python');
}

/**
 * 探测整个环境。不安装、不改动任何东西。
 * 返回可直接展示的结构，供工具与 CLI 共用。
 */
export function checkEnvironment(home) {
  const node = probeNode();
  const ffmpeg = probeFfmpeg();
  const uv = probeUv();
  const sh = probeSh();
  const python = uv.found ? { found: true, command: 'uv', version: uv.version } : probePython();
  const py = venvPython(home);

  const nodeModules = join(home, 'node_modules');
  const nodeDepsOk = existsSync(join(nodeModules, 'playwright-core')) && existsSync(join(nodeModules, 'three'));
  const venvOk = existsSync(py);
  const coreOk = nodeDepsOk && venvOk;

  const missing = [];
  if (!node.ok) missing.push(`Node 20+（当前 ${node.version}）`);
  if (!ffmpeg.ok) {
    missing.push(ffmpeg.found ? `ffmpeg 7+（当前 ${ffmpeg.major ?? '?'}.x，6.x 会让 loudnorm 误判时长）` : 'ffmpeg 7+');
  }
  if (!python.found) missing.push('Python 3.11+ 或 uv');
  if (!sh.found) missing.push('sh（Windows 装 Git for Windows）');

  return {
    lib: home,
    node,
    ffmpeg: { found: ffmpeg.found, major: ffmpeg.major, ok: ffmpeg.ok, version: ffmpeg.version },
    python,
    uv,
    sh,
    deps: { nodeModules: nodeDepsOk, venv: venvOk, core: coreOk },
    missing,
    paths: {
      node: node.path,
      sh: sh.path,
      venvPython: py,
      npm: IS_WIN ? 'npm.cmd' : 'npm',
    },
  };
}

/** 把解析出的绝对路径写进库根目录，技能与脚本读它即可，不必猜 PATH。 */
export function writeEnvFile(home) {
  const env = checkEnvironment(home);
  const payload = {
    lib: home,
    node: env.paths.node,
    npm: env.paths.npm,
    sh: env.paths.sh,
    venvPython: env.paths.venvPython,
    ffmpeg: env.ffmpeg.found ? 'ffmpeg' : null,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(join(home, ENV_FILE), `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  return payload;
}

function logTo(log) {
  return (line) => {
    log(line);
  };
}

/**
 * 安装依赖。
 *   tiers: 目前只有 core（voice / music 见 TECHNIQUE.md §1，按需再加）。
 */
export function installDeps(home, { voice = false, music = false, log = () => {} } = {}) {
  const say = logTo(log);
  const env = checkEnvironment(home);
  if (!env.node.ok) throw new Error(`Node 20+ 是必需的（当前 ${env.node.version}）。`);

  // 1. Node 包
  const nodeDepsOk = env.deps.nodeModules;
  if (!nodeDepsOk) {
    say('↓ npm install（playwright-core + three）');
    const r = runNpm(['install', '--no-audit', '--no-fund', '--loglevel=error'], home);
    if (!r.ok) throw new Error(`npm install 失败：\n${r.stderr || r.stdout}`);
  } else {
    say('✓ Node 包已就位');
  }

  // 2. 无头浏览器（已是 no-op 时会很快返回）
  say('↓ playwright chromium-headless-shell');
  const cli = join(home, 'node_modules', 'playwright-core', 'cli.js');
  if (!existsSync(cli)) throw new Error(`找不到 ${cli}：npm install 似乎没有完成。`);
  const pw = run(process.execPath, [cli, 'install', 'chromium-headless-shell'], { cwd: home });
  if (!pw.ok) throw new Error(`Chromium 下载失败：\n${pw.stderr || pw.stdout}`);

  // 3. Python venv
  const py = venvPython(home);
  const venvUsable = existsSync(py);
  if (!venvUsable) {
    if (env.uv.found) {
      say('↓ uv venv --python 3.12');
      const r = run(IS_WIN ? 'uv.exe' : 'uv', ['venv', '--quiet', '--python', '3.12', '.venv'], { cwd: home });
      if (!r.ok) throw new Error(`uv venv 失败：\n${r.stderr || r.stdout}`);
    } else {
      if (!env.python.found) throw new Error('需要 Python 3.11+ 或 uv。');
      say(`↓ ${env.python.command} -m venv .venv`);
      const r = run(env.python.command, ['-m', 'venv', '.venv'], { cwd: home });
      if (!r.ok) throw new Error(`创建 venv 失败：\n${r.stderr || r.stdout}`);
    }
  }

  // 4. Python 依赖
  const requirementSets = ['requirements.txt'];
  if (voice) requirementSets.push('requirements-voice.txt');
  if (music) requirementSets.push('requirements-music.txt');
  for (const req of requirementSets) {
    if (!existsSync(join(home, req))) continue;
    say(`↓ pip install -r ${req}`);
    const args = env.uv.found
      ? ['pip', 'install', '--quiet', '--python', py, '-r', req]
      : ['-m', 'pip', 'install', '--quiet', '--disable-pip-version-check', '-r', req];
    const command = env.uv.found ? (IS_WIN ? 'uv.exe' : 'uv') : py;
    const r = run(command, env.uv.found ? args : args, { cwd: home });
    if (!r.ok) throw new Error(`安装 ${req} 失败：\n${r.stderr || r.stdout}`);
  }

  mkdirSync(join(home, 'out'), { recursive: true });
  const written = writeEnvFile(home);
  say('');
  return { env: checkEnvironment(home), paths: written };
}
