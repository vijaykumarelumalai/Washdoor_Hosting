/// <reference types="node" />

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

test('LoginScreen.css scopes input, hover, focus, and autofill styles above global light-theme overrides', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const css = fs.readFileSync(path.resolve(__dirname, '../styles/LoginScreen.css'), 'utf8');

  assert.match(css, /#root \.wd-login-page\[data-theme\] \.wd-input-wrap input[\s\S]*?background-color:\s*var\(--wd-input-bg\)\s*!important;[\s\S]*?color:\s*var\(--wd-text\)\s*!important;/);
  assert.match(css, /#root \.wd-login-page\[data-theme\] \.wd-input-wrap input:focus\s*\{[^}]*background-color:\s*var\(--wd-input-bg\)\s*!important;/);
  assert.match(css, /#root \.wd-login-page\[data-theme\] \.wd-input-wrap input:hover\s*\{[^}]*background-color:\s*var\(--wd-input-bg\)\s*!important;/);
  assert.match(css, /\.wd-login-page\[data-theme="dark"\]\s*\{[^}]*--wd-input-bg:\s*#0c172a;/);
  assert.match(css, /\.wd-login-page\[data-theme="dark"\] \.wd-remember input\s*\{\s*color-scheme:\s*dark;\s*\}/);
});
