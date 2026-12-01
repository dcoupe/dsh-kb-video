/**
 * dsh-kb-video —— 「知识视频」：把 Lemo-Opuscar 的代码影片风格库
 * 与 video-shotcraft 的镜头配方接进 DeepSeek Harness。
 *
 * 注册两样东西：
 *   1. 技能 lemo-opuscar：驱动这个库做片（导演方法 + 99 个风格的索引）
 *   2. 工具 lemo_styles / lemo_env：列风格、查环境
 *
 * 底座是上游 2.0.0 之前的 MIT 快照（67 条风格），另从 2.0.0 的 main 补了 32 条（其 STYLE.md 为 CC BY-NC 4.0），
 * 逐字节随包分发；首次使用时复制到用户目录，不修改包内快照。
 *
 * @module dsh-kb-video
 */
import { registerSkill } from './skill.js';
import { envTool, stylesTool } from './tools.js';
import { registerCoverRoute } from './covers.js';

export const name = 'dsh-kb-video';
export const inject = ['skills', 'tools'];

function warn(message, error) {
  const detail = error instanceof Error ? `：${error.message}` : '';
  // eslint-disable-next-line no-console
  console.warn(`[dsh-kb-video] ${message}${detail}`);
}

export function apply(ctx, config = {}) {
  const settings = {
    home: typeof config?.home === 'string' && config.home.trim() !== '' ? config.home.trim() : undefined,
  };
  const disposers = [];

  // 技能：缺文件或前注不全只告警，绝不弄崩宿主启动
  try {
    disposers.push(registerSkill(ctx));
  } catch (error) {
    warn('技能注册失败，风格库本次不可用', error);
  }

  try {
    disposers.push(ctx.tools.register(stylesTool(settings)));
    disposers.push(ctx.tools.register(envTool(settings)));
  } catch (error) {
    warn('工具注册失败', error);
  }

  // 封面图给浏览器用；没有 webServer 的宿主跳过
  try {
    registerCoverRoute(ctx, settings);
  } catch (error) {
    warn('封面路由注册失败（面板会退化为纯文字卡片）', error);
  }

  const disposeAll = () => {
    for (const dispose of disposers) {
      try {
        dispose();
      } catch (error) {
        warn('注销时出错', error);
      }
    }
  };

  if (typeof ctx.effect === 'function') ctx.effect(() => disposeAll);
  else if (typeof ctx.on === 'function') ctx.on('dispose', disposeAll);
}

export { parseSkillFile, registerSkill, SKILL_NAME } from './skill.js';
export { ensureLibrary, loadStyles, resolveHome, UPSTREAM } from './library.js';
export { checkEnvironment, installDeps } from './setup.js';
