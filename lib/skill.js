/**
 * 技能注册：把 skills/lemo-opuscar/SKILL.md 注册进 DSH 技能注册表。
 *
 * 技能体只写「如何驱动这个库」，风格本身留在 library/ 里按需读取——
 * 67 份 STYLE.md 不能进上下文，只进索引。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_DIR } from './library.js';

export const SKILL_NAME = 'lemo-opuscar';

export function skillDir() {
  return join(PKG_DIR, 'skills', SKILL_NAME);
}

function unquoteYamlScalar(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\n/g, '\n').trim();
  }
  return trimmed;
}

/** 解析 SKILL.md 的 YAML 前注（只取单行 name / description）。 */
export function parseSkillFile(text) {
  const normalized = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const match = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*\n?/.exec(normalized);
  if (match === null) return { name: '', description: '', content: normalized };

  let name = '';
  let description = '';
  for (const rawLine of match[1].split('\n')) {
    const line = rawLine.trim();
    const pair = /^([A-Za-z][A-Za-z0-9_-]*):[ \t]*(.*)$/.exec(line);
    if (pair === null) continue;
    if (pair[1] === 'name') name = unquoteYamlScalar(pair[2]);
    else if (pair[1] === 'description') description = unquoteYamlScalar(pair[2]);
  }
  return { name, description, content: normalized.slice(match[0].length).trimStart() };
}

/**
 * 注册技能。技能文件缺失或前注不全只抛错给调用方记录，
 * 由 index.js 兜住，绝不让宿主启动失败。
 */
export function registerSkill(ctx) {
  const dir = skillDir();
  const parsed = parseSkillFile(readFileSync(join(dir, 'SKILL.md'), 'utf8'));
  if (parsed.name === '' || parsed.description === '' || parsed.content === '') {
    throw new Error(`技能 ${SKILL_NAME} 的 frontmatter 不完整（name / description / 正文都不能为空）`);
  }
  return ctx.skills.register({
    name: parsed.name,
    description: parsed.description,
    content: parsed.content,
    resourceBase: { kind: 'directory', path: dir },
    source: 'runtime',
  });
}
