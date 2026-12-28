const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const posix = value => value.replace(/\\/g, '/').replace(/^([A-Za-z]):/, (_, drive) => '/' + drive.toLowerCase());
const script = path.resolve(__dirname, '../start-ci-mongo.sh');

function run({ source = 'primary', mode = 'standalone', failStart = '' } = {}) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-mongo-tests-'));
  try {
    const log = path.join(temporary, 'docker.log');
    fs.writeFileSync(path.join(temporary, 'docker'), `#!/usr/bin/env bash
printf '%s\\n' "$*" >> "$TEST_DOCKER_LOG"
if [ "$1" = pull ]; then
  case "$TEST_SOURCE:$2" in
    primary:mirror.gcr.io/*|fallback:docker.io/*|last:public.ecr.aws/*) exit 0 ;;
    *) echo 'Data limit exceeded' >&2; exit 1 ;;
  esac
fi
if [ "$1" = run ] && [ -n "$TEST_FAIL_START" ]; then exit 1; fi
exit 0
`, { mode: 0o755 });
    const result = spawnSync(bash, ['-c', 'export PATH="$TEST_BIN:$PATH"; exec bash "$TEST_SCRIPT"'], {
      encoding: 'utf8', timeout: 20000,
      env: { ...process.env, MODE: mode, DOCKER_CONFIG: posix(path.join(temporary, 'credentials')), TEST_BIN: posix(temporary), TEST_SCRIPT: posix(script), TEST_DOCKER_LOG: posix(log), TEST_SOURCE: source, TEST_FAIL_START: failStart },
    });
    assert.ifError(result.error);
    return { ...result, commands: fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n') : [] };
  } finally {
    assert.equal(path.dirname(temporary), path.resolve(os.tmpdir()));
    assert.ok(path.basename(temporary).startsWith('ci-mongo-tests-'));
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

test('MongoDB startup uses the first available pinned source and loopback port', () => {
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.commands.filter(line => line.startsWith('pull ')).length, 1);
  assert.match(result.commands.find(line => line.startsWith('run ')), /127\.0\.0\.1:27019:27017.*mirror\.gcr\.io.*@sha256:/);
  assert.ok(!result.commands.some(line => line.includes('rs.initiate')));
});

test('registry quota failure falls back to Docker Hub and still initializes a replica set', () => {
  const result = run({ source: 'fallback', mode: 'replica' });
  assert.equal(result.status, 0, result.stderr);
  const pulls = result.commands.filter(line => line.startsWith('pull '));
  assert.equal(pulls.length, 2);
  assert.equal(pulls[0].split('@')[1], pulls[1].split('@')[1]);
  assert.match(result.commands.find(line => line.startsWith('run ')), /docker\.io.*--replSet security-rs/);
  assert.ok(result.commands.some(line => line.includes('rs.initiate')));
});

test('ECR remains a final fallback with the same image digest', () => {
  const result = run({ source: 'last' });
  assert.equal(result.status, 0, result.stderr);
  const pulls = result.commands.filter(line => line.startsWith('pull '));
  assert.equal(pulls.length, 3);
  assert.equal(new Set(pulls.map(line => line.split('@')[1])).size, 1);
  assert.match(result.commands.find(line => line.startsWith('run ')), /public\.ecr\.aws/);
});

test('all registries failing stops CI instead of running without MongoDB', () => {
  const result = run({ source: 'unavailable' });
  assert.notEqual(result.status, 0);
  assert.equal(result.commands.filter(line => line.startsWith('pull ')).length, 3);
  assert.ok(!result.commands.some(line => line.startsWith('run ')));
  assert.match(result.stderr, /Could not download/);
});

test('invalid mode or failed container startup cannot proceed to readiness checks', () => {
  const invalid = run({ mode: 'invalid' });
  assert.notEqual(invalid.status, 0);
  assert.deepEqual(invalid.commands, []);
  const failed = run({ failStart: '1' });
  assert.notEqual(failed.status, 0);
  assert.ok(!failed.commands.some(line => line.startsWith('exec ')));
});
