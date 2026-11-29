---
title: mdi2esm
description: markdown-it 封装与 Vue 组件管线，一个文件演示全部 Markdown 能力
---

# mdi2esm

A markdown-it wrapper with common plugins integrated. It renders Markdown into VitePress-style HTML, with code highlighting, math (KaTeX), Mermaid diagrams, ECharts charts, outlines and image zoom built in. The core markdown stack and Prism are bundled into a single browser-ready ESM artifact; framework and heavy dependencies are left as peers for the host to provide.

> 这份 README 是包文档；可编辑的能力演示在同目录 `demo.md`，demo 运行时渲染的就是它。基础语法、容器、GitHub alerts、脚注、任务列表、图标与 emoji 短码、CJK 混排、属性、目录、代码高亮、数学、图表（含表格转图表）、图片缩放，以及宿主注入的组件（`<Badge>` / `<Icon>`）和 `<script setup>` 都在 `demo.md` 里。

## 主要特点

- **VitePress 主要语法**：标题锚点与 `{#id}` 自定义锚点、frontmatter、GitHub 风格表格、emoji、任务列表、脚注、`[[toc]]` 目录、自定义容器与 GitHub alerts、代码高亮 / 行高亮 / 聚焦 / diff / 行号、代码片段导入与代码组、数学公式（KaTeX）、图片懒加载，以及 VitePress 风格的类名与样式。
- **CherryMarkdown 主要语法**：多列布局与选项卡、时间线（`:::timeline`）、音视频嵌入（`!video[]()` / `!audio[]()`）、表格配图（ECharts）、Mermaid 图表，以及 `<<<` / `@include` 片段包含。
- **Iconify 动态图标**：md 里写 `:prefix-icon-name:` 短码即渲染成 `<Icon icon="prefix:name">`，图标数据由宿主的 Iconify 仓库提供，包内不内置图标集。
- **PrismJS 替代 Shiki**：代码高亮改用 Prism 核心 + 常用语言，构建期内联进产物、同步渲染，宿主无需安装高亮库。
- **Pele 驱动 Mermaid**：`mermaidDriver` 默认 `'pele'`，可切回原生 `'mermaid'`；两者都是可选 peer，按需动态加载。
- **md 里写 Vue**：单份 md 可含一个顶层 `<script setup>` 或 `<script>`，正文 HTML 交给 Vue 运行时编译器，script 部分拼成浏览器原生 ESM 执行，合成文档组件；script 执行失败时正文仍按纯 HTML 渲染。
- **自定义元素按块级解析**：行首的带连字符标签（如 `<app-playground>`）在闭合标签独占行尾时整块按原文输出，属性跨行、块内空行都不再被拆成段落；围栏与行内代码里的同名标签不计入闭合判定，自闭合标签与闭合后仍有正文的写法保持原来的行内解析。

产物大小（`npm run build` 实测，KiB 按 1024 字节折算）：

| 产物                 | 字节    | 约 KiB |
| -------------------- | ------- | ------ |
| `dist/index.js`      | 513,077 | 501    |
| `dist/index.min.js`  | 353,200 | 345    |
| `dist/index.css`     | 47,914  | 47     |
| `dist/index.min.css` | 42,609  | 42     |

核心 markdown 栈与 Prism 内联在上面四个产物里；KaTeX / Mermaid / Pele / ECharts / medium-zoom 是可选 peer，按需动态加载，不计入此体积。

## 环境要求

- Node.js >= 20（见 `package.json` 的 `engines`）。
- 浏览器侧运行，运行时需要宿主的 import map 或打包器解析 peer 依赖。

## 安装

```sh
npm i mdi2esm
```

同时安装 peer 依赖（用到哪些功能装哪些；完整能力需要全部）：

```sh
npm i mdi2esm vue vue-style-runtime katex mermaid pele echarts
```

`echarts` 是可选的：不装时 `echarts` 围栏降级为源码块，其余功能不受影响。

## 用法

只出 HTML 字符串（不挂 Vue，纯 `innerHTML` 场景）：

```js
import { renderMarkdown, buildOutline, createConfig } from 'mdi2esm';

const config = createConfig();
const { html, headings } = await renderMarkdown('# 标题\n正文', { config });
const outline = buildOutline(headings);
```

挂成 Vue 组件——编译结果就是一个普通组件，是否响应式、什么时候重编译都由宿主决定：

```js
import { Icon } from '@iconify/vue';
import { createApp, h } from 'vue';
import { buildOutline, createConfig, createMarkdownComponent } from 'mdi2esm';

import 'mdi2esm/index.min.css';
import 'katex/dist/katex.min.css';

import { VPBadge } from './vp-badge.js'; // 宿主自己写的 <Badge>

const config = createConfig({
  mermaidDriver: 'pele', // 默认值；切原生渲染改成 'mermaid'
  markdown: {
    container: [
      { type: 'demo', title: '自定义容器' },
      // 可选：覆写开闭标签渲染，把容器变成宿主自己的组件（签名同 markdown-it-container）
      // { type: 'app-demo', openRenderer: () => '<app-demo>\n', closeRenderer: () => '</app-demo>\n' },
      // raw:true：容器内按未解析原文处理，原文经 env.rawContent 交给 openRenderer，
      // 适合让作者只写代码、由宿主包进 <textarea v-pre> 之类的取码容器。
      // 作者通常用标准三反引号围栏包住代码，prettier 能正常格式化；库取原文时自动剥掉围栏，
      // 裸代码写法也兼容。raw 仅支持 renderMarkdown 链路；直接调用 md.render 时需自行设置 env.rawSourceLines。
      // { type: 'demo', raw: true, openRenderer: (_t,_i,_o,env) => `<app-demo><textarea v-pre>\n${env.rawContent}\n</textarea>\n`, closeRenderer: () => '</app-demo>\n' },
    ],
  },
});

// 1. 取源文本：库只吃字符串，跟构建工具无关——fetch、接口返回、textarea 内容都行
const source = await fetch('./demo.md').then((res) => res.text());

// 2. markdown → 组件：frontmatter、Prism 高亮、KaTeX、<script setup> 都在内部处理
const { component, headings } = await createMarkdownComponent(source, '', config);

// 3. md 里用到的组件只注入到这一个实例，不污染全局
component.components = { ...component.components, Icon, Badge: VPBadge };

// 4. headings 是 [{ level, title, slug }]，buildOutline 整理成 { title, link, children } 的树
const outline = buildOutline(headings);

createApp({ render: () => h(component) }).mount(document.getElementById('content'));
```

`createMarkdownComponent(source, dir, config, { frontmatter })` 的入参都是纯数据：`dir` 是相对链接、相对 `import` 的基准目录；返回 `{ component, headings }`。`frontmatter` 会挂到组件实例，供模板里的 `{{ $frontmatter.xxx }}` 使用。文本变化后的重编译与并发时序也由调用方决定——demo 在 `index.html` 里就是 `await createMarkdownComponent(...)` 后替换视图组件，并用递增序号丢弃过期结果。

只要 HTML 字符串、不需要 Vue 组件时，用上面第一节的 `renderMarkdown`——两者的区别只在于要不要把结果挂成组件。

`index.html` 里取源文本就是一句 `fetch('./demo.md')`——库只吃字符串，文本从哪来跟它无关，`fetch`、接口返回、`textarea` 内容都一样。

`package.json` 的 `exports`：`.`（默认/生产 → `dist/index.min.js`，`development` → `dist/index.js`），显式 JS 入口 `mdi2esm/index`、`mdi2esm/index.min`，样式入口 `mdi2esm/index.css`、`mdi2esm/index.min.css`。

### 不打包：浏览器原生 ESM + importmap

`dist/index.min.js` 本身就是浏览器可加载的 ESM，静态导入只有 `vue` 和 `vue-style-runtime` 两个（`katex` / `pele` / `mermaid` / `echarts` 是动态 `import()`，用到才加载）。所以连 Vite 都不需要，importmap 映射 peer 即可（`echarts` 可省略，省略时降级为源码块）：

```html
<script type="importmap">
  {
    "imports": {
      "vue": "/node_modules/vue/dist/vue.esm-browser.prod.js",
      "vue-style-runtime": "/node_modules/vue-style-runtime/dist/index.min.js",
      "pele": "/node_modules/pele/dist/pele.js",
      "echarts": "/node_modules/echarts/dist/echarts.esm.min.js"
    }
  }
</script>

<script type="module">
  import { createApp, h } from 'vue';
  import { createConfig, createMarkdownComponent } from '/node_modules/mdi2esm/dist/index.min.js';

  // 宿主组件就是一个带 template 字符串的对象，没有 SFC，也没有编译步骤
  const Badge = {
    props: ['text', 'type'],
    template: '<span class="badge" :data-type="type"><slot>{{ text }}</slot></span>',
  };

  const source = await fetch('./demo.md').then((res) => res.text());
  const config = createConfig();

  // 运行时编译，和打包场景一样
  const { component } = await createMarkdownComponent(source, '', config);
  component.components = { ...component.components, Badge };
  createApp({ render: () => h(component) }).mount('#app');
</script>
```

**Vue 必须是含模板编译器的构建**，这条最容易踩。`createMarkdownComponent` 内部用 `compile()` 把 Markdown 编成模板，而 runtime-only 版的 `compile` 是个直接抛错的占位：

| 场景          | 要用的文件                                              |
| ------------- | ------------------------------------------------------- |
| importmap     | `vue/dist/vue.esm-browser.prod.js`（或 `.js`）          |
| Vite / Rollup | `resolve.alias: { vue: 'vue/dist/vue.esm-bundler.js' }` |
| webpack       | `resolve.alias: { vue: 'vue/dist/vue.esm-bundler.js' }` |

裸 `import ... from 'vue'` 在打包器里默认解析到 `vue.runtime.esm-bundler.js`，少了上面这条 alias，`createMarkdownComponent` 会在 `compile is not a function` 上挂掉。上面「挂成 Vue 组件」的示例同样要配。

本仓库的 demo 在 `index.html`（整页自包含：骨架、内联样式、内联脚本——宿主组件 `VPBadge` 与左编辑右预览逻辑都在里面），由 Vite 接管两种运行方式：

- `npm run dev`：Vite 服务根目录 `index.html`，内联脚本里的裸导入由 Vite 重写到**源码**（`mdi2esm` 经 `vite.config.mjs` 的 alias 指到 `src/index.js`）——改 src 立即生效。
- `npm run build && npm run preview`：build 把 `index.html` 当入口打进 `dist/`，所有导入解析成打包产物，**dist 自包含**——整个目录发布到 GitHub Pages（或任意静态托管）就能直接演示，无 importmap、无 node_modules 依赖；`vite preview` 服务 dist。

推 `v*` Tag 时 GitHub Actions（`.github/workflows/publish.yml` 的 `pages` job）会构建并把 dist 部署到 `gh-pages` 分支（仓库 Pages 源需指向 gh-pages / root）。

## 部署路径

库有两套互斥的路径模型：传 `paths` 时走文档站路径模型（四条公式分别处理 md 源文件、文档链接、文档资源与公共资源）；未传时走通用的 `base` 模型。

### v8 路径模型（`paths`）

文档站（多语言 md、语言目录、文档路由与静态资源分离）使用 `createConfig({ paths })`。`paths` 字段为 `i18nEnabled` / `omitDefaultLang` / `urlTransformEnabled` / `routerBase` / `docsRouterPath` / `docStaticPath` / `defaultLang` / `langs` / `lang` / `routeFullPath`，默认值见导出的 `DEFAULT_PATHS`。四条公式：

```text
md 源文件  = join(routerBase, docStaticPath, lang, docFilePath + '.md')
文档链接   = join(docsRouterPath, routeLang, 去 .md 并归一 index 的 resolvedPath)
文档资源   = join(routerBase, docStaticPath, resolvedPath)   // 相对 URL，不含 lang
公共资源   = join(routerBase, path)                         // 绝对 URL
```

```js
createConfig({
  paths: {
    i18nEnabled: true,
    routerBase: '/app/',
    docsRouterPath: '/help',
    docStaticPath: '/content',
    defaultLang: 'zh-CN',
    langs: ['zh-CN', 'en-US'], // 有效语言标识集合，不是映射表
    lang: 'zh-CN', // 也可留空，由 routeFullPath 首段推导
    routeFullPath: '/help/guide/',
  },
});
// 当前 md：/app/content/zh-CN/guide/index.md
// ./intro.md → /help/guide/intro；./img/a.png → /app/content/guide/img/a.png；/img/logo.png → /app/img/logo.png
```

`lang` 同时是 URL 段和 md 物理目录名，默认语言也有独立目录；`omitDefaultLang` 只影响路由，不影响 md 目录。`.md` 结尾（相对或根绝对）一律是文档链接，其余相对 URL 是文档资源、绝对 URL 是公共资源；文档目录链接保留尾斜杠。

库内 fetch（`<<<` / `@include` / 地图 GeoJSON）走 `resolveResource`，是独立于上一条的规则：相对路径按文档资源处理，拼 `docStaticPath` 且不带 `lang`；根绝对路径（如 `/assets/x.json`）按公共资源处理，只加 `routerBase`；外链原样返回。`@/` 前缀剥掉后按文档静态根（`docStaticPath`）拼接，不是站点根。`<script setup>` 的 import 经 `toScriptImport` 只加 `routerBase`。

### base 模型（默认）

未传 `paths` 时，md 里的相对链接、图片、`<script setup>` 里的相对 import，以及 `<<<` / `@include` / 地图 GeoJSON 的静态资源 fetch，最终 URL 都由 `createConfig({ base })` 决定。默认 `'/'`，即站点部署在域名根；放到子路径时传实际前缀：

```js
createConfig(); // ./guide/a.md → /guide/a
createConfig({ base: '/docs/' }); // ./guide/a.md → /docs/guide/a
```

`base` 不会出现在配置对象上（`paths` 模式另见上节）——`createConfig` 内部把它编成 `adapters`（`toHref` / `toSrc` / `toScriptImport` / `resolveResource` / `fetcher`），渲染层与库内 fetch 都只读 `config.adapters`，不会出现两个真相来源。`markdown.include.base` 未显式指定时继承同一个 `base`。需要非标准规则（比如把 `index.md` 归一成目录、把图片改写到 `/public`）时，覆写对应那一个函数即可，其余仍按 `base` 生成：

```js
createConfig({
  base: '/doc/',
  adapters: {
    // guide/index.md → /doc/guide/（默认实现不把 index 归一成目录）
    toHref: ({ path, resolved, hash }) => {
      if (!/\.md$/i.test(path)) return `/doc/${resolved}${hash}`;
      const route = resolved.replace(/\.md$/i, '').replace(/index$/i, '');
      return `/doc/${route}${hash}`;
    },
  },
});
```

KaTeX 的样式不属于路径配置，库也不注入 `<link>`：`katex/dist/katex.min.css` 由宿主自己引入（见上一节）。

**裸 HTML 不参与路径改写**：Markdown 里的裸 HTML（`html: true` 会渲染）中的 `<a>` / `<img>` 不经过 `link_rewrite`，子路径/嵌套部署时其中的相对链接不会加 `base` 前缀。请在 Markdown 中用链接/图片语法，或自行改写裸 HTML。

**库内 fetch 可接管**：`<<<` / `@include` 的静态文件与地图 GeoJSON 统一走 `adapters.resolveResource`（拼 URL）与 `adapters.fetcher`（默认全局 `fetch`）。SSR、带认证头、自定义缓存都可分别覆写；`onResolveError` 回调可替代默认告警（见 `expandSource`）。默认外链判定覆盖 http(s)、`mailto:`、`tel:`、`data:`、`blob:` 与 `//` 协议相对 URL，其余scheme 也原样返回。

## 样式

渲染产物的类名沿用 VitePress 风格（`.vp-doc`、`.custom-block` 等）。包内附带一套只覆盖渲染产物（`.vp-doc` 及 `.custom-block`、`.VPBadge` 等类名）的样式：

```js
import 'mdi2esm/index.min.css';
```

也可用未压缩的 `mdi2esm/index.css`。这套样式不包含站点 header、sidebar、nav、搜索等布局，宿主可以在 `:root` / `.dark` 上覆盖 `--vp-*` 变量做主题定制。代码高亮由 Prism 生成 `token` 类，配色已包含在样式里；Prism 本身已内联，无需额外安装。

`<Badge>` 这类主题组件不在包内，但样式随包发布：`index.css` 已包含 `.VPBadge` 规则与 `--vp-badge-*` 变量，宿主只需提供组件脚本。mdoc 已有自己的主题样式，只引脚本、不引这套 CSS；纯 ESM 场景同时引 CSS 与组件即可。

KaTeX 的样式与字体属于 peer，由你安装的 `katex` 包提供，需自行引入：

```js
import 'katex/dist/katex.min.css';
```

## 目录

正文里的 `[[toc]]` 生成 `.table-of-contents`（卡片式、按层级缩进），实例见 `demo.md`。右侧“大纲”栏由 `buildOutline(headings)` 从 h2–h6 生成，两者互相独立，见下面的「大纲」。

目录行为由 `createConfig({ markdown: { toc } })` 配置：

- `level`：目录包含的标题层级，默认 `[2, 3]`；
- `showAutoNumber`：标题与目录自动编号（`1` / `1.1` / …），默认 `false`；编号只作展示，不进锚点与 `headings`；
- `allowMultiToc`：是否允许多个 `[[toc]]`，默认 `true`；设为 `false` 时只渲染第一个，其余忽略并 `console.warn`。

demo 顶部提供这三个配置的开关（编号 / 多目录 / 层级），改动经 URL 参数写入并重新加载生效——`md` 是模块级单例，配置在首次渲染时锁定，运行中切换不生效。

## 组件接入（Vue）

库只内置 `ClientOnly`，md 里用到的自定义组件（`<Icon>`、`<Badge>` 等）都由宿主提供——否则模板里的标签解析不到，就是空白。

用 `createMarkdownComponent` 编译出组件后，把 md 里用到的组件挂到它的 `components` 上，只对这一个实例生效，不污染全局：

```js
const { component } = await createMarkdownComponent(source, '', config);
component.components = { ...component.components, Icon, Badge: VPBadge };
```

底层是 Vue 自身的机制，两种写法任选其一：

- **局部**：`component.components = { ...component.components, ...HOST_COMPONENTS }`，只对这一个 markdown 组件生效。
- **全局**：在 `createApp` 之后、`mount` 之前注册，整个 app 通用：

  ```js
  const app = createApp({ render: () => h(component) });
  app.component('Icon', Icon); // 之后任意组件的模板里都能写 <Icon>
  app.component('Badge', MyBadge);
  app.mount(document.getElementById('app'));
  ```

两者不要混用；`<Icon>` 只要能被模板解析到即可，与图标数据注册（`addCollection` / `addIcon`）是两回事——后者是往图标仓库塞 svg，和组件注入互不影响。

## 大纲

右侧“大纲”栏由 `buildOutline(headings)` 从渲染源（`demo.md`）的 h2–h6 生成，在 demo 里增删二级/三级标题可以看到它同步更新。它的尺寸、层级与状态取值与 VitePress 的 `VPDocAsideOutline` / `VPDocOutlineItem` 一致：1px 发丝线、1rem 内缩、链接 14px / 行高 2.2857143、当前项取 `--vp-c-text-1`，另带图样相同的 2px `.outline-marker`。

当前项由宿主做滚动同步：给链接加 `.active`（或 `aria-current="location"`），并把 `.outline-marker` 的 `top`、`opacity` 设到对应位置；demo 实现见 `index.html` 的内联脚本。

## 独立代码块

不在 markdown 内、由宿主组件自行渲染代码时，直接用 `highlightBlock`，与正文代码块共用同一套 Prism 语法与行切分：

```js
import { highlightBlock } from 'mdi2esm';

const { html, lang, ok } = highlightBlock(code, 'ts', { meta: '{2,4-5}' });
// html: <pre class="language-ts"><code><span class="line">…</span></code></pre>
// ok: false 表示语言未注册，内容已转义为纯文本
```

配套约定：

1. 宿主容器加 `mdi-code` 类，token 配色才会生效（`index.css` 里的规则是 `:is(.vp-doc, .mdi-code) .token`，深色走 `.dark`）。
2. 行号、折行、最大高度等布局由宿主控制；`html` 里每行已包好 `.line`，行号用 `counter` 实现即可。

## 公共 API

包入口共十四个导出：

- 配置：`createConfig`、`assertConfigCompatible`（单例配置冲突告警）
- v8 路径模型：`createPathResolver`、`createPathAdapters`、`DEFAULT_PATHS`、`joinPath`（以 `joinPath` 暴露的 `join` 实现）
- 渲染：`renderMarkdown`（markdown → HTML，KaTeX 已内部渲染）、`createMarkdownComponent`（markdown → Vue 组件）、`buildOutline`
- 代码块：`highlightBlock`
- 就绪：`ensureMarkdownReady`（挂载可选 emoji，幂等）
- 源展开：`expandSource`、`clearSourceCache`
- 底层：`md`（共享的 markdown-it 实例，需要自己 `parse` token 时用）

图表相关配置：`mermaidDriver`（`pele` | `mermaid`）与 `echarts: { height }`（默认 400）。

`renderMarkdown(source, { dir, config })` 异步返回 `{ html, headings }`，**不等待 emoji 挂载**（首次渲染可能未启用 emoji，需要就绪先 `await ensureMarkdownReady()`）；`createMarkdownComponent` 会先等待 emoji 就绪。`md` 是模块级单例，**一个进程只服务一套配置**——但这是实现现状、不是架构必然：真正把配置锁死成“首份生效”的只有三处改了 `md` 实例本身的操作（`mark/sub/sup` 的 `ruler.disable`、自定义容器累积注册、emoji 的 `md.use`），其余配置（`dir` / `adapters` / `level` / `lineNumbers` 等）都经每次渲染的 `env` 隔离、本身可多配置共存。切换会影响渲染的配置时 `assertConfigCompatible` 会 `console.warn`，且仅首份配置生效；SPA 多实例、测试隔离、热更新、多站点复用受此限制，属于可偿还的实现债（中期方向 `createMarkdownRenderer(config)` 工厂）。

## 开发

```sh
npm install          # 安装依赖
npm run build        # dist/index.js、dist/index.min.js、两份 CSS，外加 Vite 构建的自包含 demo（index.html + assets、public/、demo.md）
npm run dev          # Vite 开发服务（根目录 index.html，引用 src 源码，改源码即时生效）
npm run build && npm run preview    # 构建后预览 dist（http://127.0.0.1:4173）
npm test             # 运行 node:test 测试
npm run lint         # eslint 检查（--max-warnings 0）
npm run lint:fix     # eslint 自动修复
```

demo 只有这一种形态，整页自包含：`index.html` 一个文件集齐骨架、内联样式（宿主侧 `.vp-doc` 外壳）、内联脚本（宿主组件 `VPBadge` + 左编辑右预览逻辑）。dev 由 Vite 重写裸导入直跑源码；build 由 Vite 打进 `dist/`（所有依赖含 mermaid 异步 chunk、KaTeX 字体都在产物里），preview 与 GitHub Pages 消费的同一份产物。渲染源是仓库根目录的 `demo.md`（构建时拷成 `dist/demo.md`，运行时 `fetch`——换名是为了不让 `files` 白名单把 dist 里的示例源带进 npm 包），改 `demo.md` 要重新 `npm run build`。左列 textarea 编辑（输入防抖 400ms 实时预览），右列渲染结果，最右是大纲。

`npm run build` 由 `scripts/build.mjs` 驱动：先用 Vite 8（rolldown）产出库文件 `dist/index.js` / `dist/index.min.js` 与两份 CSS，再把同一份源码打进自包含 demo（`dist/index.html` + `assets/`、`public/`、`demo.md`）。宿主项目可以直接 `import 'mdi2esm'` 交给打包器处理；不打包时也可用 import map 手动映射 peer，见「不打包：浏览器原生 ESM + importmap」。

## 发布说明

`package.json` 中的 `repository` / `homepage` / `bugs` 指向 `https://github.com/nbaxp/mdi2esm`。

发布由 `.github/workflows/publish.yml` 承载：推送 `v*` Tag 时，工作流依次安装依赖、lint、构建、测试，再用 OIDC Trusted Publisher 执行 `npm publish`，随后把 `dist` 部署到 `gh-pages`。`dist` 被 gitignore、由 `npm run build` 生成，无需提交。

### 首次发布（新包）

CI 的 `npm publish` 走 OIDC Trusted Publisher，但**新包尚未发布时，npm 侧没有 Settings 页面，无法预先配置 Trusted Publisher**。因此首次推 Tag 会在 Publish 步骤返回 `404 Not Found`（不是包内容问题，前面 lint/build/test 都会通过）。首次发布须按顺序：

1. 本地 `npm login`（需 npm 账号 2FA），然后 `npm publish --otp=<OTP>`；`prepublishOnly` 会自动构建、测试、lint。
2. 包发布后，到 https://www.npmjs.com/package/<包名>/settings/access → Trusted Publisher → GitHub Actions，填 owner、repo、workflow `publish.yml` 保存。
3. 之后推 `v*` Tag 即可由 CI 用 OIDC 自动发布，无需 OTP。

### 后续发版

1. 修改 `package.json` 的 `version` 并提交。
2. `git tag vX.Y.Z && git push origin main vX.Y.Z`。
3. 工作流自动完成 lint、构建、测试、发布，并把 demo 部署到 `gh-pages`。
