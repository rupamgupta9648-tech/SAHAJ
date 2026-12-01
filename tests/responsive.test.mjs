import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const componentsCSS = readFileSync(new URL('../styles/components.css', import.meta.url), 'utf8');
const baseCSS = readFileSync(new URL('../styles/base.css', import.meta.url), 'utf8');
const screensCSS = readFileSync(new URL('../styles/screens.css', import.meta.url), 'utf8');

test('document declares a responsive viewport without disabling zoom', () => {
  assert.match(html, /name="viewport" content="width=device-width, initial-scale=1\.0, viewport-fit=cover"/);
  assert.doesNotMatch(html, /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?/i);
});

test('mobile header wraps controls below tablet widths and language buttons meet touch target size', () => {
  assert.match(componentsCSS, /@media\s*\(max-width:\s*480px\)[\s\S]*?\.app-header-inner\s*\{[^}]*flex-wrap:\s*wrap/);
  assert.match(componentsCSS, /\.lang-selector-group\s*\{[^}]*flex:\s*0\s+0\s+100%/);
  assert.match(componentsCSS, /\.lang-pill\s*\{[^}]*min-height:\s*var\(--touch-min\)/);
  assert.match(componentsCSS, /\.btn\s*>\s*svg\s*\{[^}]*width:\s*20px;[^}]*height:\s*20px;[^}]*flex:\s*0\s+0\s+20px/);
  assert.match(screensCSS, /\.preference-toggle input\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px;[^}]*flex:\s*0\s+0\s+24px/);
});

test('mobile layouts account for safe areas and preserve focus and reduced-motion styles', () => {
  assert.match(componentsCSS, /\.bottom-nav\s*\{[^}]*env\(safe-area-inset-bottom/);
  assert.match(componentsCSS, /\.modal-root\s*\{[^}]*env\(safe-area-inset-top/);
  assert.match(baseCSS, /:focus-visible\s*\{[^}]*outline:\s*3px/);
  assert.match(baseCSS, /@media\s*\(prefers-reduced-motion:\s*reduce\)/);
});

test('forms, dashboard and reminder cards allow responsive shrinking and wrapping', () => {
  assert.match(baseCSS, /\.screen-container\s*\{[^}]*min-width:\s*0/);
  assert.match(componentsCSS, /\.form-input,[\s\S]*?min-width:\s*0/);
  assert.match(componentsCSS, /\.surface-card\s*\{[^}]*min-width:\s*0/);
  assert.match(componentsCSS, /\.modal-card\s*\{[^}]*max-height:\s*min\(90dvh,\s*800px\)/);
  assert.match(componentsCSS, /\.btn\s*\{[^}]*overflow-wrap:\s*anywhere/);
});

test('history and preference dashboards use larger desktop content widths', () => {
  assert.match(screensCSS, /@media\s*\(min-width:\s*900px\)[\s\S]*?\.history-screen\s*\{[^}]*max-width:\s*960px/);
  assert.match(screensCSS, /\.reminder-form-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/);
});
