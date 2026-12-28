import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { transformSync } = require('next/dist/compiled/babel/core');
const source = readFileSync(new URL('../src/app/components/ui/Skeleton.jsx', import.meta.url), 'utf8');
const { code } = transformSync(source, {
  filename: 'Skeleton.jsx', babelrc: false, configFile: false,
  presets: [[require.resolve('next/babel'), { 'preset-env': { targets: { node: 'current' }, modules: 'commonjs' }, 'preset-react': { runtime: 'automatic' } }]],
});
const module = { exports: {} };
vm.runInNewContext(code, { module, exports: module.exports, require });
const { default: Skeleton, TableSkeletonRows } = module.exports;

test('all skeleton variants announce loading accessibly without showing fake data or interactive controls', () => {
  for (const variant of ['table', 'profile', 'dashboard', 'form', 'list', 'rows']) {
    const html = renderToStaticMarkup(React.createElement(Skeleton, { variant, label: 'Cargando prueba' }));
    assert.match(html, /role="status"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /Cargando prueba/);
    assert.match(html, /motion-safe:animate-pulse/);
    assert.doesNotMatch(html, /<(input|button|select|a)\b/);
    assert.doesNotMatch(html, /\$|Sin facturar|No hay registros/);
  }
});

test('a table skeleton uses a valid row and a cell spanning the actual table columns', () => {
  const html = renderToStaticMarkup(React.createElement('table', null, React.createElement('tbody', null,
    React.createElement(TableSkeletonRows, { columns: 8, rows: 3 }))));
  assert.match(html, /^<table><tbody><tr><td colSpan="8"/);
  assert.match(html, /data-skeleton="rows"/);
  assert.match(html, /<\/td><\/tr><\/tbody><\/table>$/);
});
