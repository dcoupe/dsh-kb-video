/**
 * dsh-kb-video 客户端半边（模板，由 tools/build-client.mjs 注入风格数据生成 client.js）。
 *
 * 视觉与交互对齐上游画廊（lemomo-ai.github.io/lemo-opuscar）：
 *   「工位」制——15 个类别各成一节，编号 + 中文标题 + 英文副标题 + 一句话说明，
 *   下面一排海报卡片；点卡片进详情页（大封面、样片、开始制作）。
 *
 * 注册两处：
 *   sidebar.panellist  id=films  order=-10  → 排在「插件」(order 0) 之前
 *   main               key=films            → 选中该图标时渲染的面板
 *
 * 样式全部走主题 token，深浅色都跟着宿主变；只有封面/光晕用图片自己的颜色。
 */
window.__ModuleLoader__.load({
  id: 'dsh-kb-video',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useState, useMemo, useCallback, useRef, useEffect } = React;

    const STYLES = __STYLES__;

    /** video-shotcraft 的镜头配方（构建时注入）。 */
    const SHOTS = __SHOTS__;
    const SHOT_VER = '__SHOTVER__';

    /** 15 个工位的一句话说明（自写，只描述作品类型，不抄画廊文案）。 */
    const STATION_BLURB = {
      剪辑纪实: '用真实影像、文件和数据剪成一支片。',
      绘画插画: '一笔一笔画出来的画面：蜡笔、水彩、油画。',
      速写板书: '边讲边画，像在黑板上当场写给你看。',
      传统工艺: '老手艺的样子和节奏：水墨、皮影、剪纸、彩窗。',
      印刷版画: '油墨压进纸里的质感：孔版、木刻、铜版、丝印。',
      平面排版: '图形和字当主角，靠网格、比例和节奏说话。',
      线稿图解: '干净的线稿，讲清一个东西怎么运转。',
      卡通动画: '经典卡通画风的角色和表演。',
      电子游戏: '游戏的画面和节奏：像素、微游戏、综艺。',
      胶片录像: '媒介本身的质感：默片、录像带、CRT。',
      屏幕界面: '在屏幕里讲：发布会、实机界面、全息。',
      发光线条: '用光画出来的画面：霓虹、电路、萤火、流场。',
      立体微缩: '真实的 3D 场景，和小小的世界。',
      仪器实证: '透过仪器看，画面里每个数字都有出处。',
      数据地图: '把数字和地方画出来：图表、地图、模拟。',
    };

    const TITLE_CN = '知识视频';

    /** 两个来源的页签。 */
    const TABS = [
      { key: 'lemo', label: 'lemo-opuscar', hint: STYLES.length + ' 种影片风格' },
      { key: 'shots', label: 'video-shotcraft', hint: SHOTS.cards.length + ' 张镜头配方' },
    ];

    /** 预览片目录的内容版本（构建时写入）：片段一重切，URL 就变，旧缓存自然失效。 */
    const CLIP_VER = '__CLIPVER__';
    /**
     * 封面也带版本：路径一改（比如改了路由前缀），旧 URL 上可能残留过 404/HTML 的缓存，
     * 换个 URL 最省事，不指望用户去硬刷新。
     */
    const COVER_VER = '__COVERVER__';
    const SHOT_COVER_VER = '__SHOTCOVERVER__';
    const coverOf = (slug) => '/kb-video/cover/' + slug + '.jpg?v=' + COVER_VER;
    /** 本地短预览片（工具生成，480p/4s），秒开。 */
    const clipOf = (slug) => '/kb-video/clip/' + slug + '.mp4?v=' + CLIP_VER;
    /** 回退用：上游 1080p 成片，需要联网。 */
    const videoOf = (slug) =>
      'https://github.com/lemomo-ai/lemo-opuscar/releases/download/films/' + slug + '.mp4';
    /** video-shotcraft 的封面帧与预览片（同样由宿主路由送出）。 */
    const shotCoverOf = (name) => '/kb-video/shotcover/' + name + '.jpg?v=' + SHOT_COVER_VER;
    const shotClipOf = (name) => '/kb-video/shotclip/' + name + '.mp4?v=' + SHOT_VER;

    /** 0:40 这种写法。 */
    function clock(sec) {
      const s = Math.max(0, Math.round(sec || 0));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    /* ------------------------------------------------------------ 基础样式 */

    const C = {
      page: {
        height: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        fontFamily: 'inherit',
      },
      shell: { maxWidth: 1360, margin: '0 auto', padding: '34px 44px 96px 30px', boxSizing: 'border-box' },
      eyebrow: {
        fontSize: 11.5,
        letterSpacing: '.14em',
        textTransform: 'uppercase',
        color: 'var(--dsw-alias-label-secondary)',
      },
      h1: {
        fontSize: 38,
        lineHeight: 1.2,
        fontWeight: 700,
        letterSpacing: '-.01em',
        margin: '14px 0 0',
      },
      lede: {
        fontSize: 14,
        lineHeight: 1.75,
        color: 'var(--dsw-alias-label-secondary)',
        margin: '12px 0 0',
        whiteSpace: 'nowrap',
      },
      station: {
        scrollMarginTop: 20,
        paddingTop: 34,
      },
      stationHead: { display: 'flex', gap: 16, alignItems: 'flex-start' },
      stationNum: {
        fontSize: 13,
        fontWeight: 700,
        letterSpacing: '.08em',
        color: 'var(--dsw-alias-brand-primary)',
        paddingTop: 6,
        minWidth: 26,
      },
      stationTitle: { fontSize: 23, fontWeight: 680, letterSpacing: '-.005em', lineHeight: 1.25 },
      stationEn: {
        fontSize: 12.5,
        color: 'var(--dsw-alias-label-secondary)',
        marginTop: 3,
        letterSpacing: '.02em',
      },
      stationBlurb: {
        fontSize: 13,
        lineHeight: 1.7,
        color: 'var(--dsw-alias-label-secondary)',
        margin: '9px 0 0',
      },
      grid: {
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(288px, 1fr))',
        gap: 22,
        marginTop: 18,
      },
    };

    /* ------------------------------------------------------------ 图标 */

    function FilmsIcon(props) {
      const size = (props && props.size) || 20;
      const active = Boolean(props && props.active);
      return h(
        'svg',
        {
          viewBox: '0 0 36 36',
          width: size,
          height: size,
          'aria-hidden': true,
          style: { display: 'block', pointerEvents: 'none' },
        },
        h('rect', {
          x: 11, y: 9, width: 17, height: 12, rx: 2.5,
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, opacity: 0.45,
        }),
        h('rect', {
          x: 9.5, y: 12, width: 17, height: 12, rx: 2.5,
          fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, opacity: 0.75,
        }),
        h('rect', {
          x: 8, y: 15, width: 17, height: 12, rx: 2.5,
          fill: active ? 'var(--dsw-alias-brand-primary)' : 'currentColor',
          opacity: active ? 1 : 0.9,
        }),
        h('path', { d: 'M14.4 18.6 L19.6 21 L14.4 23.4 Z', fill: 'var(--dsw-alias-bg-base)' }),
      );
    }

    /* ------------------------------------------------------------ 按钮 */

    function Btn(props) {
      const [hover, setHover] = useState(false);
      const kind = props.kind || 'ghost';
      const base = {
        appearance: 'none',
        cursor: props.disabled ? 'not-allowed' : 'pointer',
        borderRadius: 9,
        fontSize: 13.5,
        fontWeight: kind === 'primary' ? 620 : 500,
        padding: '10px 18px',
        transition: 'opacity 120ms ease, background 120ms ease, border-color 120ms ease',
        opacity: props.disabled ? 0.45 : 1,
        textDecoration: 'none',
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
      };
      const look =
        kind === 'primary'
          ? {
              border: '1px solid var(--dsw-alias-brand-primary)',
              background: 'var(--dsw-alias-brand-primary)',
              color: 'var(--dsw-alias-bg-base)',
              opacity: props.disabled ? 0.45 : hover ? 0.86 : 1,
            }
          : {
              border: '1px solid var(--dsw-alias-border-l2)',
              background: hover ? 'var(--dsw-alias-bg-layer-2)' : 'transparent',
              color: 'var(--dsw-alias-label-primary)',
            };
      const style = Object.assign(base, look);
      if (props.href) {
        return h('a', { href: props.href, target: '_blank', rel: 'noreferrer', style }, props.children);
      }
      return h(
        'button',
        {
          type: 'button',
          disabled: props.disabled,
          onClick: props.onClick,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          style,
        },
        props.children,
      );
    }

    /* ------------------------------------------------------------ 卡片 */

    function Card(props) {
      const [hover, setHover] = useState(false);
      const [imgOk, setImgOk] = useState(true);
      const [wantPreview, setWantPreview] = useState(false);
      const [noPreview, setNoPreview] = useState(false);
      const [playing, setPlaying] = useState(false);
      const [srcPhase, setSrcPhase] = useState(0);
      const d = props.data;

      // 悬停停留一小会儿才起播：鼠标划过不该拉一串视频下来
      useEffect(() => {
        if (!hover || noPreview) {
          setWantPreview(false);
          setPlaying(false);
          return undefined;
        }
        const t = setTimeout(() => setWantPreview(true), 140);
        return () => clearTimeout(t);
      }, [hover, noPreview]);

      return h(
        'button',
        {
          type: 'button',
          onClick: props.onClick,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          title: d.cn + ' · ' + d.en,
          style: {
            appearance: 'none',
            padding: 0,
            border: 'none',
            background: 'transparent',
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
            font: 'inherit',
            color: 'inherit',
          },
        },
        h(
          'div',
          {
            style: {
              position: 'relative',
              borderRadius: 10,
              overflow: 'hidden',
              background: 'var(--dsw-alias-bg-layer-2)',
              border: '1px solid var(--dsw-alias-border-l1)',
              boxShadow: hover ? '0 10px 26px rgba(0,0,0,.28)' : 'none',
              transform: hover ? 'translateY(-2px)' : 'none',
              transition: 'transform 160ms ease, box-shadow 160ms ease',
            },
          },
          imgOk
            ? h('img', {
                src: coverOf(d.slug),
                alt: '',
                loading: 'lazy',
                draggable: false,
                onError: () => setImgOk(false),
                style: {
                  width: '100%',
                  aspectRatio: '16 / 9',
                  objectFit: 'cover',
                  display: 'block',
                },
              })
            : h(
                'div',
                {
                  style: {
                    width: '100%',
                    aspectRatio: '16 / 9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary)',
                  },
                },
                '封面不可用',
              ),
          wantPreview && !noPreview
            ? h('video', {
                // 先播本地短片段；万一片还没生成，退回上游成片
                key: srcPhase,
                src: srcPhase === 0 ? clipOf(d.slug) : videoOf(d.slug),
                muted: true,
                autoPlay: true,
                loop: true,
                playsInline: true,
                preload: 'auto',
                // React 的 muted 偶尔不落到 DOM 上，自动播放就会被拦；这里强制一次并主动 play
                ref: (el) => {
                  if (!el) return;
                  el.muted = true;
                  el.defaultMuted = true;
                  const p = el.play();
                  if (p && typeof p.catch === 'function') p.catch(() => {});
                },
                onLoadedData: () => setPlaying(true),
                onPlaying: () => setPlaying(true),
                onError: () => {
                  setPlaying(false);
                  if (srcPhase === 0) {
                    setSrcPhase(1);
                    return;
                  }
                  setNoPreview(true);
                },
                style: {
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: playing ? 1 : 0,
                  transition: 'opacity 220ms ease',
                  pointerEvents: 'none',
                },
              })
            : null,
          h(
            'div',
            {
              style: {
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(to top, rgba(0,0,0,.55), rgba(0,0,0,0) 46%)',
                opacity: hover ? 1 : 0,
                transition: 'opacity 160ms ease',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'flex-end',
                padding: 10,
              },
            },
            h(
              'span',
              {
                style: {
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: '#fff',
                  background: 'rgba(255,255,255,.16)',
                  border: '1px solid rgba(255,255,255,.35)',
                  borderRadius: 6,
                  padding: '3px 8px',
                  backdropFilter: 'blur(4px)',
                },
              },
              '做同款 →',
            ),
          ),
        ),
        h(
          'div',
          { style: { display: 'flex', alignItems: 'baseline', gap: 7 } },
          h('span', { style: { fontSize: 15.5, fontWeight: 620 } }, d.cn),
          h(
            'span',
            { style: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', marginLeft: 'auto' } },
            clock(d.dur),
          ),
        ),
        h(
          'div',
          { style: { fontSize: 12.5, fontStyle: 'italic', color: 'var(--dsw-alias-label-secondary)', marginTop: -3 } },
          d.en,
        ),
        h(
          'div',
          {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary)',
              opacity: 0.82,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            },
          },
          '《' + (d.film || '') + '》',
          d.lic === 'MIT'
            ? null
            : h(
                'span',
                {
                  title: '该风格的 STYLE.md 来自上游 2.0.0，许可 CC BY-NC 4.0；做片不受限，但不能把文档商业化分发',
                  style: {
                    fontSize: 9.5,
                    lineHeight: 1,
                    padding: '2px 4px',
                    borderRadius: 3,
                    border: '1px solid var(--dsw-alias-border-l1)',
                  },
                },
                'NC',
              ),
        ),
      );
    }

    /* ------------------------------------------------------------ 详情 */


    /**
     * 右侧导航的一格：一条右对齐的短横线。
     * 宽度按该工位的风格数量分档；悬停时向左浮出一张三行卡片。
     */
    function RailItem(props) {
      const [hover, setHover] = useState(false);
      const on = props.on;
      return h(
        'button',
        {
          type: 'button',
          onClick: props.onClick,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          'aria-label': props.title,
          style: {
            position: 'relative',
            appearance: 'none',
            cursor: 'pointer',
            border: 'none',
            background: 'transparent',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            padding: '2px 5px',
            font: 'inherit',
          },
        },
        hover
          ? h(
              'div',
              {
                style: {
                  position: 'absolute',
                  right: 'calc(100% + 10px)',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: 248,
                  padding: '10px 12px',
                  borderRadius: 9,
                  border: '1px solid var(--dsw-alias-border-l1)',
                  background: 'var(--dsw-alias-bg-overlay)',
                  boxShadow: '0 10px 28px rgba(0,0,0,.18)',
                  pointerEvents: 'none',
                  zIndex: 10,
                  textAlign: 'left',
                },
              },
              h(
                'div',
                { style: { fontSize: 13, fontWeight: 600, lineHeight: 1.35 } },
                props.label,
              ),
              h(
                'div',
                {
                  style: {
                    fontSize: 11.5,
                    color: 'var(--dsw-alias-label-secondary)',
                    marginTop: 4,
                    lineHeight: 1.4,
                  },
                },
                props.en + ' · ' + props.count + ' 种风格',
              ),
              props.blurb
                ? h(
                    'div',
                    {
                      style: {
                        fontSize: 12,
                        color: 'var(--dsw-alias-label-secondary)',
                        marginTop: 7,
                        lineHeight: 1.68,
                      },
                    },
                    props.blurb,
                  )
                : null,
            )
          : null,
        h('span', {
          style: {
            display: 'block',
            flex: '0 0 auto',
            width: on ? props.width + 6 : props.width,
            height: on ? 3 : 2,
            borderRadius: 2,
            background: on
              ? 'var(--dsw-alias-label-primary)'
              : hover
                ? 'var(--dsw-alias-label-secondary)'
                : 'var(--dsw-alias-border-l2)',
            opacity: on ? 1 : hover ? 0.95 : 0.78,
            transition: 'width 140ms ease, height 140ms ease, background 140ms ease',
          },
        }),
      );
    }

    /**
     * 右侧刻度导航：两个页签共用同一份布局与样式，避免各写一套而漂移。
     * 钉在窗口右缘、竖直居中、自身不滚动。
     */
    function StationRail(props) {
      const groups = props.groups || [];
      const keyOf = props.keyOf || ((g) => g.name);
      return h(
        'aside',
        {
          style: {
            position: 'fixed',
            right: 0,
            top: '50%',
            transform: 'translateY(-50%)',
            zIndex: 5,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'flex-end',
            gap: 4,
            padding: '6px 4px',
          },
        },
        groups.map((g) => {
          const key = keyOf(g);
          const on = key === props.activeKey;
          // 宽度按条目数量分档：4 个 → 10px，8 个以上 → 18px
          const width = 10 + Math.max(0, Math.min(4, g.list.length - 4)) * 2;
          return h(RailItem, {
            key,
            on,
            width,
            label: String(g.index).padStart(2, '0') + ' ' + g.name,
            en: g.en,
            count: g.list.length,
            blurb: props.blurbOf ? props.blurbOf(key) : '',
            title: String(g.index).padStart(2, '0') + ' ' + g.name + ' · ' + g.list.length + ' ' + (props.unit || ''),
            onClick: () => props.onPick(key),
          });
        }),
      );
    }

    /* ------------------------------------------------------------ 页签 */

    function TabBar(props) {
      return h(
        'div',
        {
          style: {
            position: 'sticky',
            top: 0,
            zIndex: 6,
            background: 'var(--dsw-alias-bg-base)',
            paddingTop: 8,
            display: 'flex',
            alignItems: 'flex-end',
            gap: 2,
            borderBottom: '1px solid var(--dsw-alias-border-l1)',
            marginBottom: 26,
          },
        },
        TABS.map((t) => {
          const on = t.key === props.tab;
          return h(
            'button',
            {
              key: t.key,
              type: 'button',
              onClick: () => props.onTab(t.key),
              style: {
                appearance: 'none',
                cursor: 'pointer',
                border: 'none',
                background: 'transparent',
                padding: '9px 14px 10px',
                marginBottom: -1,
                borderBottom: '2px solid ' + (on ? 'var(--dsw-alias-brand-primary)' : 'transparent'),
                color: on ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
                display: 'flex',
                alignItems: 'baseline',
                gap: 8,
              },
            },
            h('span', { style: { fontSize: 13.5, fontWeight: on ? 620 : 500 } }, t.label),
            h(
              'span',
              { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', fontWeight: 400 } },
              t.hint,
            ),
          );
        }),
      );
    }

    /* ------------------------------------------------------------ 镜头卡（video-shotcraft） */

    function ShotCard(props) {
      const [hover, setHover] = useState(false);
      const [imgOk, setImgOk] = useState(true);
      const [wantPreview, setWantPreview] = useState(false);
      const [noPreview, setNoPreview] = useState(false);
      const [playing, setPlaying] = useState(false);
      const d = props.data;
      const media = (d.styles && d.styles[0]) || '';

      useEffect(() => {
        if (!hover || noPreview || !media) {
          setWantPreview(false);
          setPlaying(false);
          return undefined;
        }
        const t = setTimeout(() => setWantPreview(true), 140);
        return () => clearTimeout(t);
      }, [hover, noPreview, media]);

      return h(
        'button',
        {
          type: 'button',
          onClick: props.onClick,
          onMouseEnter: () => setHover(true),
          onMouseLeave: () => setHover(false),
          title: d.name,
          style: {
            appearance: 'none',
            padding: 0,
            border: 'none',
            background: 'transparent',
            textAlign: 'left',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
            font: 'inherit',
            color: 'inherit',
          },
        },
        h(
          'div',
          {
            style: {
              position: 'relative',
              borderRadius: 10,
              overflow: 'hidden',
              background: 'var(--dsw-alias-bg-layer-2)',
              border: '1px solid var(--dsw-alias-border-l1)',
              boxShadow: hover ? '0 10px 26px rgba(0,0,0,.28)' : 'none',
              transform: hover ? 'translateY(-2px)' : 'none',
              transition: 'transform 160ms ease, box-shadow 160ms ease',
            },
          },
          imgOk
            ? h('img', {
                src: shotCoverOf(media),
                alt: '',
                loading: 'lazy',
                draggable: false,
                onError: () => setImgOk(false),
                style: { width: '100%', aspectRatio: '16 / 9', objectFit: 'cover', display: 'block' },
              })
            : h(
                'div',
                {
                  style: {
                    width: '100%',
                    aspectRatio: '16 / 9',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 12,
                    color: 'var(--dsw-alias-label-secondary)',
                  },
                },
                '封面不可用',
              ),
          wantPreview && !noPreview
            ? h('video', {
                key: 'v',
                src: shotClipOf(media),
                muted: true,
                autoPlay: true,
                loop: true,
                playsInline: true,
                preload: 'auto',
                ref: (el) => {
                  if (!el) return;
                  el.muted = true;
                  el.defaultMuted = true;
                  const p = el.play();
                  if (p && typeof p.catch === 'function') p.catch(() => {});
                },
                onLoadedData: () => setPlaying(true),
                onPlaying: () => setPlaying(true),
                onError: () => {
                  setNoPreview(true);
                  setPlaying(false);
                },
                style: {
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: playing ? 1 : 0,
                  transition: 'opacity 220ms ease',
                  pointerEvents: 'none',
                },
              })
            : null,
          h(
            'div',
            {
              style: {
                position: 'absolute',
                inset: 0,
                background: 'linear-gradient(to top, rgba(0,0,0,.55), rgba(0,0,0,0) 46%)',
                opacity: hover ? 1 : 0,
                transition: 'opacity 160ms ease',
                display: 'flex',
                alignItems: 'flex-end',
                justifyContent: 'flex-end',
                padding: 10,
              },
            },
            h(
              'span',
              {
                style: {
                  fontSize: 11.5,
                  fontWeight: 600,
                  color: '#fff',
                  background: 'rgba(255,255,255,.16)',
                  border: '1px solid rgba(255,255,255,.35)',
                  borderRadius: 6,
                  padding: '3px 8px',
                  backdropFilter: 'blur(4px)',
                },
              },
              '做同款 →',
            ),
          ),
        ),
        h('div', { style: { fontSize: 14.5, fontWeight: 620 } }, d.name),
        h(
          'div',
          {
            style: {
              fontSize: 12,
              color: 'var(--dsw-alias-label-secondary)',
              lineHeight: 1.55,
              display: '-webkit-box',
              WebkitLineClamp: 2,
              WebkitBoxOrient: 'vertical',
              overflow: 'hidden',
            },
          },
          d.summary || '',
        ),
        h(
          'div',
          { style: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)', opacity: 0.78 } },
          [d.duration, d.energy].filter(Boolean).join(' · '),
        ),
      );
    }

    /* ------------------------------------------------------------ 做同款弹窗 */

    const RATIOS = [
      ['9:16', '竖屏 9:16'],
      ['16:9', '横屏 16:9'],
    ];
    const DURATIONS = [
      [30, '30 秒'],
      [60, '1 分钟'],
      [180, '3 分钟'],
    ];

    /** 写进提示词里的时长说法。 */
    function durationText(seconds) {
      if (seconds >= 60) {
        const m = seconds / 60;
        return Number.isInteger(m) ? m + ' 分钟' : seconds + ' 秒';
      }
      return seconds + ' 秒';
    }

    function Segments(props) {
      return h(
        'div',
        { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
        props.options.map(([value, label]) => {
          const on = value === props.value;
          return h(
            'button',
            {
              key: String(value),
              type: 'button',
              onClick: () => props.onChange(value),
              style: {
                appearance: 'none',
                cursor: 'pointer',
                borderRadius: 8,
                padding: '6px 11px',
                fontSize: 12.5,
                fontFamily: 'inherit',
                border: '1px solid ' + (on ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-border-l1)'),
                background: on ? 'var(--dsw-alias-brand-primary)' : 'transparent',
                color: on ? '#fff' : 'var(--dsw-alias-label-primary)',
                fontWeight: on ? 600 : 400,
              },
            },
            label,
          );
        }),
      );
    }

    /** 做同款的默认提示词（镜头卡片版）。 */
    function defaultShotPrompt(d) {
      const recipePath = d.source
        ? '~/lemo-opuscar-dsh/shotcraft/' + d.source.replace(/^references\//, '')
        : '';
      return (
        '用 video-shotcraft 的「' + d.name + '」镜头做一支片子。\n' +
        '做什么：' + (d.summary || '') + '\n' +
        '什么时候用：' + (d.use || '') + '\n' +
        '镜头配方在 ' + recipePath + '（先读它，按里面的做法实现）。\n' +
        '我的内容：'
      );
    }

    /** 做同款的默认提示词（风格版）。 */
    function defaultStylePrompt(d) {
      return (
        '用 Lemo-Opuscar 的「' + d.cn + '」' + d.en + ' 风格做一支片子。\n' +
        '样片：' + (d.film || '') + '\n' +
        '这一路子的画面：' + (d.line || d.lineCn || '') + '\n' +
        '先写 TREATMENT.md，再用真实绘图代码渲几张风格帧给我看，然后完整做出来。\n' +
        '我的内容：'
      );
    }

    function MakeModal(props) {
      const [ratio, setRatio] = useState('16:9');
      const [seconds, setSeconds] = useState(props.defaultSeconds || 30);
      const [text, setText] = useState(props.defaultPrompt);
      const [busy, setBusy] = useState(false);
      const [error, setError] = useState('');

      useEffect(() => {
        const onKey = (e) => {
          if (e.key === 'Escape' && !busy) props.onClose();
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
      }, [busy, props.onClose]);

      /**
       * 发送 = 把拼好的指令填进「系统输入框」的草稿，不自动发送。
       * 用户在那儿还能用 @ 引用文件、粘贴图片，再自己回车。
       */
      const send = async () => {
        if (busy) return;
        if (!props.api || !props.api.draftFilm) {
          setError('界面服务还没就绪，稍后再试。');
          return;
        }
        if (!text.trim()) {
          setError('提示词不能为空。');
          return;
        }
        setBusy(true);
        setError('');
        try {
          const lines = [
            text.trim(),
            '',
            '画幅：' + ratio + '；成片时长：约 ' + durationText(seconds) + '。',
          ];
          await props.api.draftFilm(lines.join('\n'));
          props.onClose();
        } catch (e) {
          setError((e && e.message) || '打开输入框失败，请再试一次。');
        } finally {
          setBusy(false);
        }
      };

      const label = (txt) =>
        h(
          'div',
          {
            style: {
              fontSize: 11.5,
              color: 'var(--dsw-alias-label-secondary)',
              letterSpacing: '.06em',
              marginBottom: 7,
            },
          },
          txt,
        );

      return h(
        'div',
        {
          style: {
            position: 'fixed',
            inset: 0,
            zIndex: 40,
            background: 'rgba(0,0,0,.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
          },
          onClick: (e) => {
            if (e.target === e.currentTarget && !busy) props.onClose();
          },
        },
        h(
          'div',
          {
            style: {
              width: 'min(660px, 100%)',
              maxHeight: '86vh',
              overflowY: 'auto',
              background: 'var(--dsw-alias-bg-base)',
              border: '1px solid var(--dsw-alias-border-l1)',
              borderRadius: 14,
              boxShadow: '0 24px 64px rgba(0,0,0,.35)',
              padding: 22,
              boxSizing: 'border-box',
            },
          },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'flex-start', gap: 12 } },
            h(
              'div',
              { style: { flex: 1 } },
              h('div', { style: C.eyebrow }, '做同款'),
              h('div', { style: { fontSize: 19, fontWeight: 680, marginTop: 6 } }, props.title || ''),
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: () => {
                  if (!busy) props.onClose();
                },
                'aria-label': '关闭',
                style: {
                  appearance: 'none',
                  cursor: 'pointer',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--dsw-alias-label-secondary)',
                  fontSize: 20,
                  lineHeight: 1,
                  padding: 4,
                },
              },
              '×',
            ),
          ),

          h(
            'div',
            { style: { marginTop: 20 } },
            label('比例'),
            h(Segments, { options: RATIOS, value: ratio, onChange: setRatio }),
          ),
          h(
            'div',
            { style: { marginTop: 16 } },
            label('时长'),
            h(Segments, { options: DURATIONS, value: seconds, onChange: setSeconds }),
          ),

          h(
            'div',
            { style: { marginTop: 16 } },
            label('提示词（可以改）'),
            h('textarea', {
              value: text,
              onChange: (e) => setText(e.target.value),
              rows: 8,
              onKeyDown: (e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') send();
              },
              style: {
                width: '100%',
                boxSizing: 'border-box',
                padding: '11px 13px',
                fontSize: 13,
                lineHeight: 1.65,
                borderRadius: 9,
                border: '1px solid var(--dsw-alias-border-l1)',
                background: 'var(--dsw-alias-bg-layer-1)',
                color: 'var(--dsw-alias-label-primary)',
                outline: 'none',
                resize: 'vertical',
                fontFamily: 'inherit',
              },
            }),
          ),

          error
            ? h(
                'div',
                { style: { marginTop: 12, fontSize: 12.5, color: 'var(--dsw-alias-state-error-primary)' } },
                error,
              )
            : null,

          h(
            'div',
            { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 16 } },
            h(
              'button',
              {
                type: 'button',
                onClick: send,
                'aria-label': '发送',
                title: '填进输入框，可用 @ 引用文件',
                style: {
                  appearance: 'none',
                  width: 40,
                  height: 40,
                  padding: 0,
                  borderRadius: 20,
                  border: 'none',
                  background: 'var(--dsw-alias-brand-primary)',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: busy ? 'default' : 'pointer',
                  opacity: busy ? 0.55 : 1,
                  transition: 'opacity 140ms ease',
                },
              },
              h(
                'svg',
                {
                  viewBox: '0 0 24 24',
                  width: 18,
                  height: 18,
                  fill: 'none',
                  stroke: 'currentColor',
                  strokeWidth: 2.3,
                  strokeLinecap: 'round',
                  strokeLinejoin: 'round',
                },
                h('path', { d: 'M12 19V5' }),
                h('path', { d: 'M5 12l7-7 7 7' }),
              ),
            ),
          ),
        ),
      );
    }

    function ShotsPanel(props) {
      const [modalCard, setModalCard] = useState(null);
      const [activeStation, setActiveStation] = useState('');
      const stationRefs = useRef({});
      const pageRef = useRef(null);

      const groups = useMemo(() => {
        const cats = SHOTS.categories || {};
        const order = Object.keys(cats);
        const byCat = new Map();
        for (const c of SHOTS.cards) {
          if (!byCat.has(c.cat)) byCat.set(c.cat, []);
          byCat.get(c.cat).push(c);
        }
        return [...byCat.keys()]
          .sort((a, b) => {
            const ia = order.indexOf(a);
            const ib = order.indexOf(b);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
          })
          .map((k, i) => ({
            key: k,
            name: (cats[k] && cats[k].zh) || k,
            en: (cats[k] && cats[k].en) || k,
            index: i + 1,
            list: byCat.get(k),
          }));
      }, []);

      const scrollToStation = useCallback((key) => {
        const el = stationRefs.current[key];
        if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, []);

      useEffect(() => {
        const page = pageRef.current;
        if (!page) return undefined;
        const onScroll = () => {
          const edge = page.getBoundingClientRect().top + 110;
          let current = '';
          for (const g of groups) {
            const el = stationRefs.current[g.key];
            if (el && el.getBoundingClientRect().top <= edge) current = g.key;
          }
          setActiveStation(current || (groups[0] ? groups[0].key : ''));
        };
        onScroll();
        page.addEventListener('scroll', onScroll, { passive: true });
        return () => page.removeEventListener('scroll', onScroll);
      }, [groups]);

      return h(
        'div',
        { style: C.page, ref: pageRef },
        h(
          'div',
          { style: C.shell },
          h(TabBar, { tab: props.tab, onTab: props.onTab }),

          h(
            'div',
            { style: C.eyebrow },
            'video-shotcraft · ' + SHOTS.cards.length + ' 张镜头配方 · ' + groups.length + ' 类',
          ),
          h('h1', { style: C.h1 }, '一个镜头，一个配方'),
          h(
            'p',
            { style: C.lede },
            '124 张可编辑的镜头配方，配 150 段动作预览。挑一个镜头，给它你的内容——做法、时长、能量、为什么这么拍，配方里都写好了。',
          ),

          groups.map((g) =>
            h(
              'section',
              {
                key: g.key,
                ref: (el) => {
                  stationRefs.current[g.key] = el;
                },
                style: C.station,
              },
              h(
                'div',
                { style: C.stationHead },
                h('div', { style: C.stationNum }, String(g.index).padStart(2, '0')),
                h(
                  'div',
                  { style: { flex: 1 } },
                  h('div', { style: C.stationTitle }, g.name),
                  h('div', { style: C.stationEn }, g.en + ' · ' + g.list.length + ' 个镜头'),
                ),
              ),
              h(
                'div',
                { style: C.grid },
                g.list.map((c) =>
                  h(ShotCard, {
                    key: c.name,
                    data: c,
                    onClick: () => setModalCard(c),
                  }),
                ),
              ),
            ),
          ),

          // 右侧刻度：与 lemo-opuscar 页签同一份组件
          h(StationRail, {
            groups,
            activeKey: activeStation,
            keyOf: (g) => g.key,
            unit: '个镜头',
            onPick: scrollToStation,
          }),
        ),

        // 点卡片直接弹配置窗，不跳详情页
        modalCard
          ? h(MakeModal, {
              data: modalCard,
              title: modalCard.name,
              defaultPrompt: defaultShotPrompt(modalCard),
              api: props.api,
              onClose: () => setModalCard(null),
            })
          : null,
      );
    }

    /* ------------------------------------------------------------ 面板 */

    function FilmsPanel(props) {
      const [modalStyle, setModalStyle] = useState(null);
      const [activeStation, setActiveStation] = useState('');
      const stationRefs = useRef({});
      const pageRef = useRef(null);

      const groups = useMemo(() => {
        const map = new Map();
        for (const s of STYLES) {
          if (!map.has(s.cat)) map.set(s.cat, []);
          map.get(s.cat).push(s);
        }
        return [...map.entries()].map(([name, list], i) => ({
          name,
          index: i + 1,
          en: list[0].catEn || '',
          list,
        }));
      }, []);

      const scrollToStation = useCallback((name) => {
        const el = stationRefs.current[name];
        if (el && typeof el.scrollIntoView === 'function') {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, []);

      // 右侧目录跟随滚动高亮：谁最后一个越过视口上沿，谁就是当前工位
      useEffect(() => {
        const page = pageRef.current;
        if (!page) return undefined;
        const onScroll = () => {
          const edge = page.getBoundingClientRect().top + 110;
          let current = '';
          for (const g of groups) {
            const el = stationRefs.current[g.name];
            if (el && el.getBoundingClientRect().top <= edge) current = g.name;
          }
          setActiveStation(current || (groups[0] ? groups[0].name : ''));
        };
        onScroll();
        page.addEventListener('scroll', onScroll, { passive: true });
        return () => page.removeEventListener('scroll', onScroll);
      }, [groups]);

      return h(
        'div',
        { style: C.page, ref: pageRef },
        h(
          'div',
          { style: C.shell },

          h(TabBar, { tab: props.tab, onTab: props.onTab }),

          // 头部
          h('div', { style: C.eyebrow }, 'Lemo-Opuscar · ' + STYLES.length + ' 种影片风格 · ' + groups.length + ' 个工位'),
          h('h1', { style: C.h1 }, '拍一个属于你自己的电影'),
          h(
            'p',
            { style: C.lede },
            '99 种画风，99 种讲法。挑一个工位，讲你的故事——画面、配音、配乐、字幕全部由 agent 写代码做出来，不用视频模型。',
          ),

          // 工位
          groups.map((g) =>
            h(
              'section',
              {
                key: g.name,
                ref: (el) => {
                  stationRefs.current[g.name] = el;
                },
                style: C.station,
              },
              h(
                'div',
                { style: C.stationHead },
                h('div', { style: C.stationNum }, String(g.index).padStart(2, '0')),
                h(
                  'div',
                  { style: { flex: 1 } },
                  h('div', { style: C.stationTitle }, g.name),
                  h('div', { style: C.stationEn }, g.en + ' · ' + g.list.length + ' 种风格'),
                  STATION_BLURB[g.name]
                    ? h('p', { style: C.stationBlurb }, STATION_BLURB[g.name])
                    : null,
                ),
              ),
              h(
                'div',
                { style: C.grid },
                g.list.map((s) =>
                  h(Card, {
                    key: s.slug,
                    data: s,
                    onClick: () => setModalStyle(s),
                  }),
                ),
              ),
            ),
          ),

          // 右侧刻度：钉在窗口右缘、竖直居中、自身不滚动
          h(StationRail, {
            groups,
            activeKey: activeStation,
            unit: '种风格',
            blurbOf: (name) => STATION_BLURB[name] || '',
            onPick: scrollToStation,
          }),
        ),

        // 点卡片直接弹配置窗，不跳详情页
        modalStyle
          ? h(MakeModal, {
              data: modalStyle,
              title: modalStyle.cn,
              defaultPrompt: defaultStylePrompt(modalStyle),
              defaultSeconds: Math.round(modalStyle.dur || 40),
              api: props && props.api,
              onClose: () => setModalStyle(null),
            })
          : null,
      );
    }

    /* ------------------------------------------------------------ 启动动作 */

    /**
     * 开一个新会话并真的把指令发出去。
     * 先用 sessions.create + prompt；不成就退回 startSession 的草稿填充，
     * 至少让用户按一次回车就能开工。
     */
    async function startFilm(ctx, text) {
      const sessions = ctx.get('sessions');
      const uiWorkspace = ctx.get('uiWorkspace');

      if (sessions && uiWorkspace) {
        try {
          const sid = await sessions.create({});
          if (sid === undefined || sid === null) throw new Error('create 没有返回会话 id');
          let sent = false;
          await sessions.using(sid, { source: 'controllerOperation' }, async (ref) => {
            const r = await ref.binding.session.prompt([{ type: 'text', text: text }], 'queue');
            sent = Boolean(r && r.ok);
            if (r && r.ok === false) {
              throw new Error((r.error && r.error.message) || '会话拒绝了这条消息');
            }
          });
          if (!sent) throw new Error('消息没有发出去');
          uiWorkspace.openSession(sid);
          return;
        } catch (e) {
          if (typeof console !== 'undefined' && console.warn) {
            console.warn('[dsh-kb-video] 自动发送失败，改为填充草稿：' + ((e && e.message) || e));
          }
        }
      }

      if (uiWorkspace) {
        uiWorkspace.startSession(undefined, { prompt: text, whenDraftExists: 'replace' });
        return;
      }
      throw new Error('找不到会话服务，无法开始制作。');
    }

    /**
     * 把拼好的指令填进「真正的」输入框（新会话草稿），不发送。
     *
     * 这是我们唯一能用上系统输入框能力的办法：客户端没有 composer 服务，
     * 无法把那个输入框搬进弹窗；但 `uiWorkspace.startSession` 接受
     * DraftInitializationOptions，可以把内容预填进去——用户在那边就能用 @、
     * 粘贴图片、自己按回车。
     */
    async function draftFilm(ctx, text) {
      const uiWorkspace = ctx.get('uiWorkspace');
      if (!uiWorkspace) throw new Error('找不到界面服务，无法打开输入框。');
      uiWorkspace.startSession(undefined, { prompt: text, whenDraftExists: 'replace' });
    }

    /* ------------------------------------------------------------ 插件 */

    return {
      inject: ['slots'],
      apply(ctx) {
        const api = {
          startFilm: (text) => startFilm(ctx, text),
          draftFilm: (text) => draftFilm(ctx, text),
        };

        function Panel() {
          const [tab, setTab] = useState('lemo');
          const shared = { api: api, tab: tab, onTab: setTab };
          return tab === 'shots' ? h(ShotsPanel, shared) : h(FilmsPanel, shared);
        }

        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            { name: 'sidebar.panellist', id: 'films', order: -10, label: () => TITLE_CN },
            FilmsIcon,
          ),
        );

        ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: 'films' }, Panel));
      },
    };
  },
});
