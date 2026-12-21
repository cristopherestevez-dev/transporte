const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const { transformSync } = require('next/dist/build/swc');

test('the general app starts at sign-in and preserves existing installed app identity', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, '../public/atlas-choferes.webmanifest')));
  assert.equal(manifest.name, 'Atlas Ops');
  assert.equal(new URL(manifest.start_url, 'https://atlasops.com.ar').pathname, '/login');
  assert.equal(manifest.id, '/mis-viajes');
  assert.equal(manifest.scope, '/');
  for (const icon of manifest.icons) {
    const iconUrl = new URL(icon.src, 'https://atlasops.com.ar');
    const bytes = fs.readFileSync(path.join(__dirname, '../public', iconUrl.pathname));
    assert.equal(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`, icon.sizes);
  }
});

function setup() {
  const states = [], effects = [], events = new Map();
  let index = 0;
  const react = { ...React, createContext: () => ({ Provider: 'provider' }), useRef: value => ({ current: value }), useState: initial => {
    const slot = index++; states[slot] = slot === 0 ? false : initial;
    return [states[slot], value => { states[slot] = typeof value === 'function' ? value(states[slot]) : value; }];
  }, useEffect: effect => effects.push(effect) };
  const window = { isSecureContext: true, matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), addEventListener: (name, callback) => events.set(name, callback), removeEventListener: name => events.delete(name) };
  const navigator = { userAgent: 'Android Chrome', platform: 'Linux', maxTouchPoints: 1 };
  const source = fs.readFileSync(path.join(__dirname, '../src/app/components/AppInstallation.jsx'), 'utf8');
  const { code } = transformSync(source, { filename: 'AppInstallation.jsx', jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', 'window', 'navigator', code)(name => name === 'react' ? react : name.startsWith('./ui/') ? {} : require(name), mod, mod.exports, window, navigator);
  const element = mod.exports.AppInstallationProvider({ children: 'content' });
  const cleanup = effects.map(effect => effect());
  return { states, events, context: element.props.value, cleanup, window };
}

test('installation waits for a click and consumes the browser prompt only once', async () => {
  const app = setup();
  let prompted = 0, prevented = 0;
  app.events.get('beforeinstallprompt')({ preventDefault: () => prevented++, prompt: async () => prompted++, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  assert.equal(prompted, 0);
  assert.equal(prevented, 1);
  await Promise.all([app.context.install(), app.context.install()]);
  assert.equal(prompted, 1);
  app.events.get('appinstalled')();
  assert.equal(app.states[0], true);
  assert.equal(app.states[2], false);
  app.cleanup.forEach(fn => fn?.());
  assert.equal(app.events.size, 0);
});

test('browsers without an installation prompt receive manual instructions', async () => {
  const app = setup();
  await app.context.install();
  assert.equal(app.states[2], true);
  assert.equal(app.states[1], false);
  app.cleanup.forEach(fn => fn?.());
});
