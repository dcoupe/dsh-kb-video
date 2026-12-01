# dsh-kb-video · 知识视频

DeepSeek Harness 的**视频创作面板**：左侧栏一个「知识视频」入口，里面两个页签，两条做片路线。

| 页签 | 内容 | 来源 |
|---|---|---|
| **lemo-opuscar** | 99 种代码影片风格 · 15 个工位 | [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) |
| **video-shotcraft** | 124 张镜头配方 · 10 类 | [video-shotcraft](https://github.com/Vincentwei1021/video-shotcraft) |

两种都是**写代码做片子**：画面、配音、配乐、音效、字幕全部由代码生成，**不用视频模型**。

```
一个风格/镜头 + 一个选题
   → TREATMENT.md（三套结构 + 选型）
   → 风格帧（真实绘图代码，自己先看）
   → 配音 → 转写回检 → 配乐 → 动画 → 混音 → 渲染
   → film.mp4 + poster.jpg + .srt + CREDITS + build.sh
```

## 安装

在 **插件** 页添加：本地目录指定本仓库，或直接从 npm 装：

```powershell
npm install dsh-kb-video     # 或在插件页输入包名
```

装完刷新一下页面（客户端模块在页面加载时装配）。同一配置档下每个会话都可用。

> **入口突然不见了？** 看配置档 `~/.dsh/profiles/<profile>/package.json` 的 `dsh.profile.bundles` 里还有没有 `dsh-kb-video`。同时安装/启用别的插件时，那次操作会重写整个数组，可能把这一条挤掉（并发写入互相覆盖）。重新启用一次即可。

## 界面怎么用

- 顶部两个**页签**吸顶；右侧一条**贴窗口右缘、竖直居中**的刻度导航，随滚动高亮当前工位，悬停浮出三行卡片（编号名称 / 英文 · 数量 / 一句说明）。
- 卡片带**本地封面**；**鼠标停在封面上自动播放预览片**（480p、静音、悬停才加载，移开即中断请求）。全部素材随包分发，不联网也能预览。
- **点卡片直接弹配置窗**：比例（竖屏 9:16 / 横屏 16:9）、时长（30 秒 / 1 分钟 / 3 分钟）、可编辑的提示词，右下角一个 **↑ 发送**。
- 发送 = 把指令**填进会话输入框的草稿**（不自动发出）。你在那儿还能用 `@` 引用文件、粘贴图片，再自己按回车。

## 第一次用

```powershell
node "$env:USERPROFILE\lemo-opuscar-dsh\lemo.mjs" lib      # 首次会把库复制出来，打印 LIB=<路径>
node "$env:USERPROFILE\lemo-opuscar-dsh\lemo.mjs" env      # 看环境缺什么
node "$env:USERPROFILE\lemo-opuscar-dsh\lemo.mjs" setup    # 装依赖（约 350 MB，几分钟）
```

`setup` 只装一次，落在 `~/lemo-opuscar-dsh`，不动插件包本身。

**系统工具**（`env` 会逐项报告）：

| | 要求 | 说明 |
|---|---|---|
| Node | 20+ | 渲染与工具链 |
| ffmpeg | **7+** | 6.x 会让 `loudnorm` 误判音频长度；Windows 上装静态构建并加进 PATH |
| Python | 3.11+ 或 uv | 有 uv 时优先用它建 3.12 的 venv |
| sh | Git for Windows | `build.sh`／`mux.sh` 是 sh 脚本，Windows 上必须 |
| GPU | 可选 | 3D 与着色器类风格要真 GPU，虚拟显卡上会渲染空白 |

## 用

装好后直接说：

> 用**油画厚涂**的风格做一支 45 秒的片子，讲我家那个咖啡园。

> 用 video-shotcraft 的 **assemble-then-type-flyin** 镜头做一支产品开场。

风格名可以用英文、中文或文件夹名。没想好就让它列一遍。

## 命令

```powershell
node "$LIB/lemo.mjs" lib                  # 打印 LIB=<路径>
node "$LIB/lemo.mjs" env                  # 环境自检
node "$LIB/lemo.mjs" setup [--voice]      # 装依赖；--voice 加配音与语音回检
node "$LIB/lemo.mjs" styles               # 列 99 个风格
node "$LIB/lemo.mjs" style impasto        # 打印某个风格的 STYLE.md
node "$LIB/lemo.mjs" demo impasto         # 取该风格的样片源码（学技术用）
```

两个工具：`lemo_styles`（按关键词／类别查风格）、`lemo_env`（查环境与库路径）。
124 张镜头配方在 `<home>/shotcraft/shots/<类别>/*.md`，直接读即可。

## 限制

- **一支片约 30–60 分钟**，token 消耗不小；超过两三分钟的片子时间与成本成倍增长。
- 风格是对着 Claude 调出来的，用别的模型**需要自己验证与重调**，不保证复现。
- 三个风格（黑白漫画分格、文字闪切、搞笑历史卡通）需要用户自备图片生成工具——本快照里没有对应样片源码。
- 只做程序化画面：**没有实拍、没有真人表演**，要真实感请用视频模型。
- Windows 上渲染必须经 Git Bash 的 `sh`，纯 PowerShell 跑不了 `build.sh`。

## 配置

```yaml
- id: dsh-kb-video
  config:
    home: D:\lemo\opuscar    # 库与依赖的位置，默认 ~/lemo-opuscar-dsh
```

也可以用环境变量 `LEMO_DSH_HOME`。

## 出处与许可

**这个包是混合许可，不是单一 MIT。**

| 内容 | 许可 | 商用 |
|---|---|---|
| 插件代码（`lib/`、`client.js`、`skills/`、`locale/`、`icon.svg`、`cordis.patch.yml`） | MIT | ✅ |
| 67 条风格文档（提交 `8814b84c` 快照） | MIT | ✅ |
| **32 条风格文档**（来自上游 `main`） | **CC BY-NC 4.0** | ❌ **禁商用** |
| `library/shotcraft/`（video-shotcraft 配方） | Apache-2.0 | ✅ 需署名 + 保留 LICENSE |
| 封面与预览片 | 上游 CC BY 4.0 / CC0 的衍生 | ✅ 需署名 |

所以：**可以自由用来做片，做出来的片子完全归你、商用无限制**；但**不能**把带 NC 的那 32 条文档打包进收费产品/服务。要那样做需要上游商业许可（`lemomo.studio@gmail.com`）。

细节、改动说明与核对命令见 [NOTICE.md](NOTICE.md)。
