const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const { transformSync } = require('next/dist/build/swc');

function compile(file, imports) {
  const source = fs.readFileSync(path.join(__dirname, '../src/app/components/ui', file), 'utf8');
  const { code } = transformSync(source, { filename: file, jsc: { parser: { syntax: 'ecmascript', jsx: true }, transform: { react: { runtime: 'automatic' } } }, module: { type: 'commonjs' } });
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(name => imports[name] || require(name), mod, mod.exports);
  return mod.exports.default;
}
const Title = compile('Title/Title.jsx', { react: { ...React, useId: () => 'test-tooltip', useState: () => [false, () => {}], useRef: () => ({ current: null }), useEffect: () => {}, useLayoutEffect: () => {} } });
const Button = compile('Button/button.jsx', { '../Title/Title': { default: Title, __esModule: true }, '@heroui/react': { Button: 'hero-button', Spinner: 'spinner' } });
const render = props => {
  const element = Button.render(props, props.testRef);
  return element.type === Title ? Title(element.props).props.children[0] : element;
};

test('styled tooltips preserve native click handlers, refs and popover targets', () => {
  let clicks = 0;
  const ref = { current: null };
  const element = render({ native: true, title: 'Descargar', popoverTarget: 'download', onClick: () => clicks++, children: 'Icono', testRef: ref });
  assert.equal(element.type, 'button');
  assert.equal(element.props.title, undefined);
  assert.equal(element.props.ref, ref);
  assert.equal(element.props.popoverTarget, 'download');
  element.props.onClick({ defaultPrevented: false });
  assert.equal(clicks, 1);
});

test('disabled buttons and links retain their protections after adding a tooltip', () => {
  let clicks = 0;
  for (const props of [{ native: true }, { as: 'a', href: '/facturacion' }]) {
    const element = render({ ...props, title: 'Acción', disabled: true, onClick: () => clicks++ });
    element.props.onClick({ defaultPrevented: false });
    if (props.as) { assert.equal(element.props.href, undefined); assert.equal(element.props.tabIndex, -1); }
    else assert.equal(element.props.disabled, true);
  }
  assert.equal(clicks, 0);
});

test('HeroUI actions and existing keyboard focus handlers remain intact', () => {
  const action = () => {};
  let focused = false;
  const element = render({ title: 'Guardar', onPress: action, onFocus: () => { focused = true; } });
  assert.equal(element.props.onPress, action);
  element.props.onFocus({ defaultPrevented: false, currentTarget: {} });
  assert.equal(focused, true);
});

test('focusing an already hovered icon keeps its tooltip positioned and visible', () => {
  const anchor = {};
  const updates = [];
  let stateIndex = 0, refIndex = 0;
  const ActiveTitle = compile('Title/Title.jsx', {
    react: { ...React, useId: () => 'active-tooltip',
      useState: () => [stateIndex++ === 0, value => updates.push(value)],
      useRef: () => ({ current: refIndex++ === 0 ? anchor : null }),
      useEffect: () => {}, useLayoutEffect: () => {},
    },
    'react-dom': { createPortal: element => element },
  });
  // The tooltip is already open from pointer hover; focus must not clear its coordinates.
  anchor.closest = () => ({});
  const element = ActiveTitle({ content: 'Editar', children: React.createElement('button') }).props.children[0];
  element.props.onFocus({ currentTarget: anchor, defaultPrevented: false });
  assert.deepEqual(updates, []);
});
