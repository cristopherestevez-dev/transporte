import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { loadBillingSection } from '../src/lib/load-billing-section.mjs';

const require = createRequire(import.meta.url);
const { parse } = require('next/dist/compiled/babel/parser');
const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));

function staticImports(entry, visited = new Set()) {
  if (visited.has(entry)) return [];
  visited.add(entry);
  const ast = parse(readFileSync(entry, 'utf8'), { sourceType: 'module', plugins: ['jsx'] });
  return ast.program.body.flatMap(node => {
    if (!['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type) || !node.source) return [];
    const specifier = node.source.value;
    const base = specifier.startsWith('@/') ? path.join(sourceRoot, specifier.slice(2)) : specifier.startsWith('.') ? path.resolve(path.dirname(entry), specifier) : null;
    if (!base) return [specifier];
    const resolved = [base, ...['.jsx', '.js', '.mjs', '/index.jsx', '/index.js'].map(extension => base + extension)]
      .find(candidate => /\.(jsx?|mjs)$/.test(candidate) && existsSync(candidate));
    return resolved ? [specifier, ...staticImports(resolved, visited)] : [specifier];
  });
}

test('initial screen import graphs do not eagerly include PDF, canvas or PDF reader libraries', () => {
  for (const entry of ['app/views/EmpresaDetail.jsx', 'app/views/Balance.jsx', 'app/views/Facturacion.jsx', 'app/views/ViajeDetail.jsx', 'app/components/ui/FacturacionTable/FacturacionTable.jsx']) {
    const imports = staticImports(path.join(sourceRoot, entry));
    assert.ok(!imports.some(name => /^(jspdf|html2canvas|pdfjs-dist)(\/|$)/.test(name)), `${entry} eagerly loads an export library`);
  }
});

function billingApi() {
  const calls = [];
  const api = Object.fromEntries(['getCobranzasNacionales', 'getCobranzasInternacionales', 'getPagosNacionales', 'getPagosInternacionales']
    .map(method => [method, async () => { calls.push(method); return [method]; }]));
  return { api, calls };
}

test('opening Balance does not also fetch the parent payment and collection tables', async () => {
  const { api, calls } = billingApi();
  assert.equal(await loadBillingSection(api, 'balance'), null);
  assert.deepEqual(calls, []);
});

test('billing tabs request only their own data when selected', async () => {
  for (const [section, prefix] of [['cobranzas', 'getCobranzas'], ['pagos', 'getPagos']]) {
    const { api, calls } = billingApi();
    const result = await loadBillingSection(api, section);
    assert.deepEqual(calls, [prefix + 'Nacionales', prefix + 'Internacionales']);
    assert.deepEqual(result, { nacionales: [calls[0]], internacionales: [calls[1]] });
  }
});

test('lazy data failures propagate so the section can offer a retry', async () => {
  const { api } = billingApi();
  api.getPagosNacionales = async () => { throw new Error('Sin conexión'); };
  await assert.rejects(loadBillingSection(api, 'pagos'), /Sin conexión/);
  await assert.rejects(loadBillingSection(api, 'desconocida'), /inválida/);
});
