import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildOutline, createConfig, createMarkdownComponent, md, renderMarkdown } from '../src/index.js';
import { escapeInvalidInterpolations, resolvePath } from '../src/render.js';
import { RENDER_CASES } from './fixtures/render-cases.js';

const fence = '```';

for (const { name, source, check } of RENDER_CASES) {
  test(`渲染：${name}`, async () => {
    const { html } = await renderMarkdown(source, { dir: 'guide/' });
    assert.ok(check(html), `输出不符合预期：${html.slice(0, 300)}`);
  });
}

test('配置：locale=en 切换容器与复制按钮文案', async () => {
  const config = createConfig({ locale: 'en' });
  assert.match((await renderMarkdown('::: tip\n内容\n:::', { dir: 'guide/', config })).html, /TIP/);
  assert.match(
    (await renderMarkdown(`${fence}js\nlet a=1\n${fence}`, { dir: 'guide/', config })).html,
    /title="Copy code"/,
  );
});

test('配置：markdown.lineNumbers 开启全局行号', async () => {
  const config = createConfig({ markdown: { lineNumbers: true } });
  assert.match((await renderMarkdown(`${fence}js\nlet a=1\n${fence}`, { config })).html, /line-numbers-wrapper/);
});

test('配置：markdown.math=false 关闭公式占位', async () => {
  const config = createConfig({ markdown: { math: false } });
  assert.doesNotMatch((await renderMarkdown('公式 $x^2$', { config })).html, /md-math-placeholder/);
});

test('配置：markdown.container 注册自定义容器', async () => {
  const config = createConfig({ markdown: { container: [{ type: 'demo', title: '演示' }] } });
  const { html } = await renderMarkdown('::: demo\n内容\n:::', { config });
  assert.match(html, /<div class="demo custom-block">/);
  assert.match(html, /演示/);
  assert.match((await renderMarkdown('::: demo\n再次\n:::', { config })).html, /<div class="demo custom-block">/);
});

test('配置：自定义容器与内置容器冲突时报错', async () => {
  const config = createConfig({ markdown: { container: [{ type: 'tip' }] } });
  await assert.rejects(() => renderMarkdown('正文', { config }), /与内置容器冲突/);
});

test('配置：自定义容器可覆写 openRenderer/closeRenderer，内部 textarea 空行原样保留', async () => {
  const config = createConfig({
    markdown: {
      container: [
        {
          type: 'app-demo',
          openRenderer: () => '<app-demo>\n',
          closeRenderer: () => '</app-demo>\n',
        },
      ],
    },
  });
  const source = '::: app-demo\n<textarea v-pre>\nconst a = 1;\n\nconst b = 2;\n</textarea>\n:::';
  const { html } = await renderMarkdown(source, { config });
  assert.match(html, /<app-demo>\s*<textarea v-pre>\s*const a = 1;\n\nconst b = 2;\n<\/textarea>\s*<\/app-demo>/);
  assert.doesNotMatch(html, /custom-block/);
});

const rawDemoConfig = createConfig({
  markdown: {
    container: [
      {
        type: 'raw-demo',
        raw: true,
        openRenderer: (_tokens, _idx, _options, env) =>
          `<app-demo>\n<textarea v-pre>\n${env.rawContent}\n</textarea>\n`,
        closeRenderer: () => '</app-demo>\n',
      },
    ],
  },
});

test('配置：raw 容器把原文交给 openRenderer，作者无需写 textarea', async () => {
  const source = [
    '::: raw-demo',
    'import { ref } from "vue";',
    '',
    'export default { template: `<b>{{ n }}</b>` };',
    ':::',
  ].join('\n');
  const { html } = await renderMarkdown(source, { config: rawDemoConfig });
  // 原文完整、无 HTML 转义、无 <p> 包裹、无重复输出
  assert.match(
    html,
    /<textarea v-pre>\nimport \{ ref \} from "vue";\n\nexport default \{ template: `<b>\{\{ n \}\}<\/b>` \};/,
  );
  assert.doesNotMatch(html, /&quot;|&lt;p&gt;|<p>/);
  assert.equal((html.match(/import \{ ref \}/g) ?? []).length, 1);
});

test('配置：raw 容器自动剥掉外层围栏，prettier 可正常格式化内部代码', async () => {
  const source = ['::: raw-demo', '', `${fence}js`, 'const a = 1;', '', 'const b = 2;', fence, '', ':::'].join('\n');
  const { html } = await renderMarkdown(source, { config: rawDemoConfig });
  assert.match(html, /<textarea v-pre>\nconst a = 1;\n\nconst b = 2;\n<\/textarea>/);
  assert.doesNotMatch(html, /```|<p>/);
});

test('配置：raw 容器剥围栏时保留围栏内的首尾空行', async () => {
  const source = ['::: raw-demo', '', `${fence}js`, '', 'const a = 1;', '', fence, '', ':::'].join('\n');
  const { html } = await renderMarkdown(source, { config: rawDemoConfig });
  assert.match(html, /<textarea v-pre>\n\nconst a = 1;\n\n<\/textarea>/);
});

test('配置：同页多个 raw 容器各自取到自己的原文', async () => {
  const source = ['::: raw-demo', 'const a = 1;', ':::', '', '::: raw-demo', 'const b = 2;', ':::'].join('\n');
  const { html } = await renderMarkdown(source, { config: rawDemoConfig });
  const blocks = html.match(/<textarea v-pre>[\s\S]*?<\/textarea>/g) ?? [];
  assert.equal(blocks.length, 2);
  assert.match(blocks[0], /const a = 1;/);
  assert.doesNotMatch(blocks[0], /const b = 2;/);
  assert.match(blocks[1], /const b = 2;/);
});

test('配置：raw 容器内围栏中以冒号开头的行最终不被掩码污染', async () => {
  const source = ['::: raw-demo', '', `${fence}yaml`, 'a: 1', fence, '', ':::'].join('\n');
  const { html } = await renderMarkdown(source, { config: rawDemoConfig });
  assert.match(html, /a: 1/);
  assert.doesNotMatch(html, /\uE000/);
});

test('配置：raw 容器缺少原文上下文时显式报错', async () => {
  await renderMarkdown('::: raw-demo\nconst a = 1;\n:::', { config: rawDemoConfig });
  assert.throws(() => md.render('::: raw-demo\nconst a = 1;\n:::', {}), /rawSourceLines/);
});

test('resolvePath：处理 ./ 与 ../', () => {
  assert.equal(resolvePath('guide/', './a.md'), 'guide/a.md');
  assert.equal(resolvePath('guide/parts/', '../a.md'), 'guide/a.md');
  assert.equal(resolvePath('', 'a/b/../c.md'), 'a/c.md');
});

test('escapeInvalidInterpolations：合法插值保留，非法插值转义为实体', () => {
  assert.equal(escapeInvalidInterpolations('文本 {{ $frontmatter.title }} 尾'), '文本 {{ $frontmatter.title }} 尾');
  assert.equal(escapeInvalidInterpolations('{{ $frontmatter.a.b }}'), '{{ $frontmatter.a.b }}');
  assert.equal(
    escapeInvalidInterpolations('{{ $frontmatter..title }}'),
    '&#123;&#123; $frontmatter..title &#125;&#125;',
  );
});

test('renderMarkdown 收集 h2-h6 标题（h1 页面标题不进目录）', async () => {
  const { headings: collected } = await renderMarkdown('# H1\n## H2\n### H3\n#### H4\n##### H5');
  assert.deepEqual(
    collected.map((h) => h.level),
    [2, 3, 4, 5],
  );
});

test('buildOutline：按 level 生成层级树', async () => {
  const { headings } = await renderMarkdown('## A\n### B\n## C');
  const tree = buildOutline(headings);
  assert.equal(tree.length, 2);
  assert.equal(tree[0].title, 'A');
  assert.equal(tree[0].children[0].title, 'B');
  assert.equal(tree[1].title, 'C');
});

test('headings 带源码行号 line（1-based）', async () => {
  const { headings } = await renderMarkdown('## 一\n\n正文\n\n## 二');
  assert.deepEqual(
    headings.map((h) => h.line),
    [1, 5],
  );
});

test('headings.line 含 frontmatter/script 剥离偏移', async () => {
  const src = '---\ntitle: T\n---\n\n<script setup>\nconst a = 1\n</script>\n\n## 标题';
  const { headings } = await createMarkdownComponent(src, '', createConfig(), { frontmatter: {} });
  assert.equal(headings[0].line, 9);
});

test('http(s) 外链加 target/rel，但不注入图标 DOM（对齐 VitePress 默认）', async () => {
  const { html } = await renderMarkdown('[VitePress](https://vitepress.dev) 文本');
  assert.match(html, /<a href="https:\/\/vitepress\.dev" target="_blank" rel="noreferrer">VitePress<\/a>/);
  assert.equal(html.includes('vp-external-link-icon'), false);
  assert.equal(html.includes('<svg'), false);
});

test('mailto/tel 外链只加 target，不加图标', async () => {
  const { html } = await renderMarkdown('[邮件](mailto:a@b.com) [电话](tel:123)');
  assert.match(html, /target="_blank"/);
  assert.equal(html.includes('vp-external-link-icon'), false);
});

test('内部链接不加 target 与图标', async () => {
  const { html } = await renderMarkdown('[内部](/guide/index.md)');
  assert.equal(html.includes('target="_blank"'), false);
  assert.equal(html.includes('vp-external-link-icon'), false);
});

test('根绝对路径也经 toHref，由宿主适配器决定 base 与路由', async () => {
  const config = createConfig({
    base: '/docs/',
    adapters: {
      toHref: ({ resolved, hash }) => `/docs/route/${resolved.replace(/\.md$/, '')}${hash}`,
    },
  });
  const { html } = await renderMarkdown('[根绝对](/guide/index.md)', { config });
  assert.match(html, /href="\/docs\/route\/guide\/index"/);
});

test('协议相对链接原样输出，不经 toHref', async () => {
  const config = createConfig({ adapters: { toHref: () => '/SHOULD-NOT-APPEAR' } });
  const { html } = await renderMarkdown('[协议相对](//x.com/a)', { config });
  assert.match(html, /href="\/\/x\.com\/a"/);
  assert.equal(html.includes('SHOULD-NOT-APPEAR'), false);
});

test('image =WxH 解析为 width/height 并剥离尺寸后缀', async () => {
  const { html } = await renderMarkdown('![a](img.png =200x300)');
  assert.match(html, /<img src="[^"]*img\.png"[^>]*width="200" height="300"/);
});

test('图片懒加载默认关闭（对齐 VitePress），不附加 loading', async () => {
  const { html } = await renderMarkdown('![a](img.png)');
  assert.ok(!/loading="lazy"/.test(html));
});

test('markdown.image.lazyLoad=true 时相对路径图片加 loading=lazy', async () => {
  const config = createConfig({ markdown: { image: { lazyLoad: true } } });
  const { html } = await renderMarkdown('![a](img.png)', { config });
  assert.match(html, /<img[^>]*loading="lazy"/);
});

test('lazyLoad=true 时外链/data 图片仍不加 loading', async () => {
  const config = createConfig({ markdown: { image: { lazyLoad: true } } });
  const { html } = await renderMarkdown('![a](https://x.com/a.png)\n\n![b](data:image/png;base64,AAA)', { config });
  assert.ok(!/loading="lazy"/.test(html));
});

test('image =Wx 仅设置 width', async () => {
  const { html } = await renderMarkdown('![a](img.png =200x)');
  assert.match(html, /width="200"/);
  assert.ok(!/height="\d+"/.test(html));
});

test('image =xH 仅设置 height', async () => {
  const { html } = await renderMarkdown('![a](img.png =x300)');
  assert.match(html, /height="300"/);
  assert.ok(!/width="\d+"/.test(html));
});

test('外链 image =WxH 同样设置尺寸且不改 src（外链不附加 loading）', async () => {
  const { html } = await renderMarkdown('![a](https://x.com/a.png =100x50)');
  assert.match(html, /<img src="https:\/\/x\.com\/a\.png"[^>]*width="100" height="50"/);
  assert.ok(!/loading="lazy"/.test(html));
});

test('无尺寸语法的图片不含 width/height', async () => {
  const { html } = await renderMarkdown('![a](img.png)');
  assert.ok(!/width=/.test(html));
  assert.ok(!/height=/.test(html));
});

test('渲染期的 rebase：marker 不输出，被包含文件的相对链接按其目录解析', async () => {
  const src =
    '<!-- @include-start: guide/parts/ -->\n\n[链接](./next.md)\n\n<!-- @include-end -->\n\n[页面链接](./other.md)';
  const { html } = await renderMarkdown(src);
  assert.equal(html.includes('@include-start'), false);
  assert.equal(html.includes('@include-end'), false);
  assert.match(html, /href="\/guide\/parts\/next"/);
  assert.match(html, /href="\/other"/);
});

test('自定义块标签：属性跨行且 > 独占行时整块保留，不转义', async () => {
  const src = `<app-playground
  :component="Fake"
  tag="x"
>
  <app-child v-bind="values" />
</app-playground>`;
  const { html } = await renderMarkdown(src);
  assert.ok(!html.includes('&lt;app-playground'), html);
  assert.match(html, /<app-playground[\s\S]*<app-child[\s\S]*<\/app-playground>/);
});

test('自定义块标签：块内空行不截断', async () => {
  const src = `<app-playground :component="Fake">
  <el-button @click="x">打开</el-button>

  <app-dialog v-if="x">内容</app-dialog>
</app-playground>`;
  const { html } = await renderMarkdown(src);
  assert.ok(!html.includes('&lt;app-dialog'), html);
  assert.match(html, /<app-dialog v-if="x">内容<\/app-dialog>/);
});

test('自定义块标签：> 与末个属性同行时结构干净（不包 <p>）', async () => {
  const src = `<app-playground
  :component="Fake"
  tag="x">
  <app-child />
</app-playground>`;
  const { html } = await renderMarkdown(src);
  assert.ok(!html.includes('&lt;app-playground'), html);
  assert.ok(!/^<p>\s*<app-playground/.test(html), html);
});

test('自定义行内标签仍走行内解析，不被当成块', async () => {
  const { html } = await renderMarkdown('文字 <app-inline :x="y">hi</app-inline> 结束');
  assert.match(html, /^<p>文字 <app-inline[^>]*>hi<\/app-inline> 结束<\/p>/);
});

test('标准 HTML 块标签（div）不受自定义规则影响', async () => {
  const { html } = await renderMarkdown('<div\n  id="x"\n>\n  hi\n</div>');
  assert.match(html, /^<div/);
});

test('自定义块标签：同名嵌套按最外层闭合，后续 markdown 正常解析', async () => {
  const src = ['<app-tree>', '  <app-tree>child</app-tree>', '</app-tree>', '', '后续 **加粗**'].join('\n');
  const { html } = await renderMarkdown(src);
  assert.match(html, /<app-tree>\s*<app-tree>child<\/app-tree>\s*<\/app-tree>/);
  assert.match(html, /<strong>加粗<\/strong>/);
});

test('自定义块标签：围栏代码里的同名闭合标签不参与判定', async () => {
  const src = ['<app-demo>', `${fence}html`, '<app-demo>inner</app-demo>', fence, '</app-demo>', '', '后文'].join('\n');
  const { html } = await renderMarkdown(src);
  assert.ok(html.includes(`${fence}html`), html);
  assert.ok(html.includes('<app-demo>inner</app-demo>'), html);
  assert.match(html, /<p>后文<\/p>/);
});

test('自定义块标签：自闭合标签仍走行内解析', async () => {
  const { html } = await renderMarkdown('<app-demo\n  :x="1"\n/>');
  assert.ok(!/^<app-demo[\s\S]*<\/app-demo>/.test(html), html);
  assert.ok(html.includes('&lt;app-demo') || html.includes('<p>'), html);
});

test('自定义块标签：同行闭合后仍有正文时按行内解析', async () => {
  const { html } = await renderMarkdown('<app-inline>hi</app-inline> 后面 **加粗**');
  assert.match(html, /^<p><app-inline>hi<\/app-inline> 后面 <strong>加粗<\/strong><\/p>/);
});
