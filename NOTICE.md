# 出处与许可

## 本插件的代码

`lib/`、`skills/`、`locale/`、`icon.svg`、`cordis.patch.yml` —— MIT，见 [LICENSE](LICENSE)。

## `library/` 里的东西

`library/` 是 **Lemo-Opuscar** 的混合快照，来自两个提交：

| 来源 | 内容 | 许可 |
|---|---|---|
| 提交 `8814b84c`（2026-11-10，2.0.0 之前最后一个版本） | 67 条风格的 `STYLE.md` / `DEMO.md`、`AGENTS.md` / `DIRECTOR.md` / `TECHNIQUE.md` / `MY-STYLES.md`、`core/`、`tools/`、依赖清单 | **MIT**（该提交整仓 MIT） |
| `main`（2.0.0 及之后） | 另外 32 条风格的 `STYLE.md` / `DEMO.md`；全部 99 条的 `style.json` 元数据 | 文档 **CC BY-NC 4.0**；`style.json` 属 data/configuration，按上游规则 4 仍是 **MIT** |

- 仓库：<https://github.com/lemomo-ai/lemo-opuscar>
- 作者：Lemomo（LemoLab）

**为什么是混合的**：上游在 2026-11-12 发布 2.0.0，把文档（`STYLE.md`／`DEMO.md`／各份指南）从 MIT 改成 CC BY-NC 4.0，原因是风格库被打包进付费产品售卖。新 `LICENSE` 自己写明：2.0.0 之前发布的版本、以及从它们 fork 出来的，保留发布时的许可。所以 67 条原件仍是 MIT；后加的 32 条只能按 CC BY-NC 用。

**这带来一条实际约束**：本插件里的 32 份 `STYLE.md` / `DEMO.md` 是 **非商业** 的。
你**用它们做片子（含商业片、客户片）不受限制**——上游的附加许可明确覆盖这一点；
但**不能把这些文档本身（或改写版）打包进收费产品/服务**。要那样做，需要上游的商业许可：`lemomo.studio@gmail.com`，或只保留那 67 条 MIT 风格。

面板卡片右下角带 **NC** 标记的就是那 32 条。

### 保留了哪些

| 路径 | 内容 |
|---|---|
| `AGENTS.md` `DIRECTOR.md` `TECHNIQUE.md` `MY-STYLES.md` | 上游的四份方法论文档 |
| `core/` | 渲染、TTS、语音回检、采样器、音效、混流工具 |
| `tools/` | `fetch.sh` 等资产获取脚本 |
| `styles/README.md` | 风格索引 |
| `styles/<slug>/STYLE.md` | 99 个风格的美术指导（67 条 MIT + 32 条 CC BY-NC） |
| `styles/<slug>/DEMO.md` | 每个风格样片的制作说明 |
| `styles/<slug>/style.json` | 99 条风格元数据（取自 main，MIT） |
| `covers/<slug>.jpg` | 99 张封面缩略图——由上游同提交的 `styles/<slug>/poster.jpg` 等比裁切并缩到 640×360（原图 1920×1080；缩后共约 3.6 MB） |
| `package.json` `package-lock.json` `requirements*.txt` `LICENSE` | 依赖清单与许可 |

### 去掉了哪些（为减小体积，不影响做片）

- `styles/<slug>/demo/`（样片源码，约 100 MB）——需要时用 `node "$LIB/lemo.mjs" demo <slug>` 从同一提交按需取
- `styles/<slug>/poster.jpg` 原图（1920×1080，共 23 MB）——只保留了两者等比裁切后的 640×360 缩略图，放在 `covers/`
- `docs/`、`styleboard/`、`board/`（站媒与画廊图片）
- `plugin/`（上游的 Claude Code 插件包装，含一个会另建一份库的 `setup.sh`）
- `MAINTAINING.md`（给库添加风格的内部流程，作者专用）

`covers/` 是从原图裁切的衍生品，许可随原图（该提交整仓 MIT）。

`clips/` 是从**上游成片**截取前 4 秒、压成 480p 无音轨的衍生片段。成片按上游许可是 **CC BY 4.0**
（"the demo films … and their subtitles: Creative Commons Attribution 4.0"），所以：

- 署名：*demo films by Lemomo (LemoLab), in Lemo-Opuscar*，链接 <https://github.com/lemomo-ai/lemo-opuscar>，
  许可 <https://creativecommons.org/licenses/by/4.0/>。
- **已改动**：截取前 4 秒、缩到 480px 宽、去掉音轨、重新编码（H.264 CRF 31）。
- 每段 30–150 KB，共约 10 MB。生成工具在 `tools/fetch-clips.mjs`（走 HTTP Range 只取文件头部，
  不必下载整部成片）。

完整样片不随包分发：面板的卡片点开是配置弹窗（比例/时长/提示词），点发送会把指令填进
会话输入框；想看整片可以到上游画廊
（`https://lemomo-ai.github.io/lemo-opuscar/zh/styles/<slug>/`），或直接播 Release 上的
1080p 成片（`https://github.com/lemomo-ai/lemo-opuscar/releases/download/films/<slug>.mp4`，
99 个 slug 全部有对应文件），需要联网。

每一个保留下来的文件与上游**逐字节一致**，没有任何改写。可用下面的命令核对。

### 核对方式

```sh
git clone --quiet --filter=blob:none --no-checkout https://github.com/lemomo-ai/lemo-opuscar.git /tmp/lemo-up
git -C /tmp/lemo-up checkout --quiet 8814b84c4e0f2c02884ea815eb43b67334aedeb1 -- \
  AGENTS.md DIRECTOR.md TECHNIQUE.md MY-STYLES.md LICENSE package.json package-lock.json \
  requirements.txt requirements-voice.txt requirements-music.txt core tools styles/README.md
# 只比较我们保留了的那部分：
diff -r --exclude=demo --exclude=poster.jpg /tmp/lemo-up/core library/core && \
diff -r /tmp/lemo-up/tools library/tools && echo "一致"
```

## 第二部分：video-shotcraft（镜头配方）

面板的第二个页签来自 **video-shotcraft**：

- 仓库：<https://github.com/Vincentwei1021/video-shotcraft>
- 站点：<https://vincentwei1021.github.io/video-shotcraft/>
- 作者：Vincent Wei
- 许可：**Apache-2.0**（全文见 `library/shotcraft/LICENSE`）

随包分发的内容与改动：

| 路径 | 内容 | 是否改动 |
|---|---|---|
| `library/shotcraft/shots/**` | 124 张镜头配方 markdown + 上游的 `ATTRIBUTION.md` | **未改动**，原样复制 |
| `library/shotcovers/<name>.jpg` | 150 张封面帧 | **已改动**：从上游 `media/<name>.mp4` 抽第 0.4 秒一帧、缩到 480 宽、转 JPEG |
| `library/shotclips/<name>.mp4` | 150 段预览片 | **已改动**：截前 5 秒、缩到 480p、去音轨、H.264 CRF 31 重编码 |
| `lib/shotcraft.json` | 124 张卡片的目录（摘要／用途／时长／能量／意图） | 由上游 `gallery/api/library.json` 抽取 |

抓取与转码脚本：`tools/fetch-shotcraft.mjs`（走 Pages 上的 `media/`，不下载整个仓库）。

上游 `ATTRIBUTION.md` 另有一层说明，请一并阅读：镜头卡的动效手法研究自公开发布的宣传片与开源项目，**所有实现均为从零重写**，仓库不含原片片段、截图、美术资产或品牌元素。

## 第三方内容

按上游的许可声明，以下内容不在任何许可范围内，本插件也没有包含它们：

- **Clawd**（那只小橙色角色）——Anthropic 的设计与名称，出现在上游 `OPUSCAR 98`、感谢片与 Mascot Screencast 中。本插件不含任何它的图像。
- **六条配音轨**（Chalkboard、Circuit Board、Tabletop App Flythrough、Isometric People Scene、Scratchboard Long Take 用 Microsoft Edge TTS；Broadcast News Package 用豆包 TTS）——本插件不含样片音视频。
- **字体、采样库、HDRI、模型**——`core/fonts`（OFL）与 `core/assets/polyhaven`（CC0）保留在原位并带各自的许可文件；更大的采样库由 `tools/fetch.sh` 在需要时下载。用户做的片子里用到什么，就在 `CREDITS` 里标什么。
- **贡献的风格**：`styles/memphis-diorama/` 由 [@EianLu](https://x.com/EianLu) 贡献，`styles/crayon-world/` 由 [@2nd1st](https://github.com/2nd1st) 贡献，两位已书面授权随这份 MIT 快照分发。署名请写成 *Memphis Diorama by EianLu, in Lemo-Opuscar by Lemomo (LemoLab)* 与 *Crayon World 3D by 2nd1st, in Lemo-Opuscar by Lemomo (LemoLab)*。

## 用这个库做的片子

**归做片子的人，商用无限制，不需要署名，也不需要向任何人付费。** 上游与我们对此都没有额外要求。

上游的 2.0.0+ 版本另有规则，与本快照无关；如果你要从上游拿新风格，请读它当时的 `LICENSE`。

## 我们的立场

这不是法律意见。我们选择用 MIT 时代的快照合法地分发，并在这里把出处、范围与核对方法全部摊开，是因为原作者的顾虑（风格库被拿去收费）是正当的。**如果你要做的是对外收费产品，建议直接联系原作者买商业许可**：`lemomo.studio@gmail.com` —— 那样你能持续拿到新风格，也省得站在对面。
