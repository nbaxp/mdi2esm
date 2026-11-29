import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildSetupModuleSource } from '../src/markdown-script.js';

test('buildSetupModuleSource 拼出 ESM setup 并返回声明的绑定', () => {
  const src = buildSetupModuleSource(
    { attrs: ' setup', content: "import { ref } from 'vue';\nconst t = ref(0);" },
    'guide/',
  );
  assert.ok(src !== null);
  assert.match(src, /import \{ ref \} from 'vue';/);
  assert.match(src, /export function setup\(\) \{[\s\S]*const t = ref\(0\);/);
  assert.match(src, /return \{ ref: ref, t: t \};/);
});

test('无 <script setup> 返回 null', () => {
  assert.equal(buildSetupModuleSource({ attrs: '', content: 'x' }, 'guide/'), null);
});
