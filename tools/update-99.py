"""把风格库从 67 条扩到 99 条。

许可边界（上游 LICENSE 的规则）：
  - .md（STYLE.md / DEMO.md / README）  2.0.0 起是 CC BY-NC 4.0
  - style.json 属 data/configuration     仍按规则 4 的 MIT
  - poster.jpg 属影片海报                CC BY 4.0

因此本脚本：
  1. 99 条的 style.json 全部取 main（MIT，元数据，名字与分类因此统一）
  2. 只新增那 32 条的 STYLE.md / DEMO.md（CC BY-NC，随包非商业分发并署名）
  3. 原有 67 条 STYLE.md / DEMO.md 保持 MIT 原件不动
  4. 32 条新封面的缩略图补进 library/covers
  5. 重新生成 library/styles/README.md（我自己生成的索引，MIT）
  6. 重写 lib/styles.json（99 条，带 licence 标记）
"""
import json
import os
import shutil
import sys

from PIL import Image

PKG = r"C:\Users\duan\Desktop\DSH\dsh-lemo-opuscar"
MAIN = r"C:\Users\duan\Desktop\DSH\build\upstream-main"
LIB = os.path.join(PKG, "library")
COVERS = os.path.join(LIB, "covers")
W, H, QUALITY = 640, 360, 82


def resize(src, dst):
    img = Image.open(src).convert("RGB")
    w, h = img.size
    target = W / H
    if w / h > target:
        nw = int(h * target)
        left = (w - nw) // 2
        img = img.crop((left, 0, left + nw, h))
    else:
        nh = int(w / target)
        top = (h - nh) // 2
        img = img.crop((0, top, w, top + nh))
    img = img.resize((W, H), Image.LANCZOS)
    img.save(dst, "JPEG", quality=QUALITY, optimize=True, progressive=True)


def main():
    main_styles = os.path.join(MAIN, "styles")
    lib_styles = os.path.join(LIB, "styles")
    slugs = sorted(
        d for d in os.listdir(main_styles)
        if os.path.isdir(os.path.join(main_styles, d)) and d != "_template"
    )
    existing = {
        d for d in os.listdir(lib_styles)
        if os.path.isdir(os.path.join(lib_styles, d)) and d != "_template"
    }
    added = [s for s in slugs if s not in existing]
    print(f"main={len(slugs)}  ours={len(existing)}  new={len(added)}")

    # 1+2+3：style.json 全量同步；新增风格的 md 拷进来
    for slug in slugs:
        dst_dir = os.path.join(lib_styles, slug)
        os.makedirs(dst_dir, exist_ok=True)
        src_cfg = os.path.join(main_styles, slug, "style.json")
        if os.path.exists(src_cfg):
            shutil.copyfile(src_cfg, os.path.join(dst_dir, "style.json"))
        if slug in added:
            for name in ("STYLE.md", "DEMO.md"):
                src = os.path.join(main_styles, slug, name)
                if os.path.exists(src):
                    shutil.copyfile(src, os.path.join(dst_dir, name))

    # 4：新增风格的封面
    os.makedirs(COVERS, exist_ok=True)
    made = 0
    for slug in slugs:
        dst = os.path.join(COVERS, slug + ".jpg")
        if os.path.exists(dst):
            continue
        src = os.path.join(main_styles, slug, "poster.jpg")
        if not os.path.exists(src):
            print(f"  ! no poster: {slug}")
            continue
        resize(src, dst)
        made += 1
    print(f"covers added: {made}  total: {len([f for f in os.listdir(COVERS) if f.endswith('.jpg')])}")

    # 5+6：索引与面板数据
    rows = []
    for slug in slugs:
        cfg_path = os.path.join(lib_styles, slug, "style.json")
        if not os.path.exists(cfg_path):
            print(f"  ! no style.json: {slug}")
            continue
        with open(cfg_path, encoding="utf-8") as f:
            cfg = json.load(f)
        rows.append({
            "slug": slug,
            "num": cfg.get("num"),
            "en": cfg.get("en"),
            "cn": cfg.get("cn"),
            "categoryEn": cfg.get("category_en"),
            "categoryCn": cfg.get("category_cn"),
            "film": cfg.get("film"),
            "line": cfg.get("line"),
            "lineCn": cfg.get("line_cn"),
            "uses": cfg.get("uses", []),
            "dur": cfg.get("dur", 0),
            # 这份 STYLE.md / DEMO.md 的许可：新加的 32 条是 CC BY-NC 4.0
            "lic": "CC-BY-NC-4.0" if slug in added else "MIT",
        })
    rows.sort(key=lambda r: int(r["num"]) if str(r["num"]).isdigit() else 999)
    with open(os.path.join(PKG, "lib", "styles.json"), "w", encoding="utf-8") as f:
        json.dump(rows, f, ensure_ascii=False, indent=1)
    print(f"lib/styles.json: {len(rows)} styles")

    # 自己生成的索引（MIT），替代上游那份 CC BY-NC 的 README.md
    groups = {}
    for r in rows:
        groups.setdefault((r["categoryCn"], r["categoryEn"]), []).append(r)
    lines = [
        "# 风格索引 · Style index",
        "",
        "由 dsh-lemo-opuscar 从各风格的 `style.json` 生成（数据部分 MIT）。",
        "点文件夹名进 `STYLE.md`（该风格的规范）。",
        "",
    ]
    for (cn, en), items in groups.items():
        lines.append(f"## {cn} {en}（{len(items)}）")
        lines.append("")
        lines.append("| 风格 | Style | 文件夹 | 样片 |")
        lines.append("|---|---|---|---|")
        for r in items:
            lines.append(f"| {r['cn']} | {r['en']} | [`{r['slug']}`]({r['slug']}/STYLE.md) | *{r['film']}* |")
        lines.append("")
    with open(os.path.join(lib_styles, "README.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    print(f"library/styles/README.md: {len(groups)} categories")

    nc = [r["slug"] for r in rows if r["lic"] != "MIT"]
    print(f"CC BY-NC 的 STYLE.md: {len(nc)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
