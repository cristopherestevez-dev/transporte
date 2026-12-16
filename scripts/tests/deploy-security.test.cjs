const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

test('deployment preflight blocks weak, absent and mismatched private configuration', () => {
  const script = fs.readFileSync(path.join(__dirname, '../deploy-vps.sh'), 'utf8');
  const start = script.indexOf('let input =');
  const end = script.indexOf("});'", start);
  assert.ok(start > 0 && end > start);
  const code = script.slice(start, end + 3);
  const valid = () => ({ services: {
    backend: { environment: { JWT_SECRET: 'a'.repeat(64), MONGODB_URI: 'mongodb://database/transporte' } },
    frontend: { environment: { JWT_SECRET: 'a'.repeat(64), NEXTAUTH_SECRET: 'b'.repeat(64) } },
  } });
  const run = config => {
    const process = { stdin: new EventEmitter(), exitCode: 0 };
    vm.runInNewContext(code, { process, Buffer, console: { log() {}, error() {} } });
    process.stdin.emit('data', JSON.stringify(config)); process.stdin.emit('end');
    return process.exitCode;
  };
  assert.equal(run(valid()), 0);
  for (const [service, key, value] of [
    ['backend', 'JWT_SECRET', 'weak'], ['frontend', 'NEXTAUTH_SECRET', 'weak'],
    ['frontend', 'JWT_SECRET', 'different'.repeat(8)], ['backend', 'MONGODB_URI', ''],
  ]) {
    const config = valid(); config.services[service].environment[key] = value;
    assert.equal(run(config), 1, key);
  }
  assert.equal(run({}), 1);
});
