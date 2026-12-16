// Never print matched values: CI logs must not become another secret store.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const files = execFileSync('git', ['ls-files', '-z'], { cwd: root }).toString().split('\0').filter(Boolean);
const findings = [];
const rules = [
  ['private-key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ['github-token', /\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{60,255})\b/],
  ['aws-access-key', /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/],
  ['google-api-key', /\bAIza[A-Za-z0-9_-]{35}\b/],
];
for (const file of files) {
  if (/(^|\/)\.env(?:\.|$)/.test(file) && !/\.example$/.test(file)) findings.push([file, 'tracked-environment']);
  if (/\.(?:pem|key|p12|pfx|dump|bak|archive(?:\.gz)?|bson(?:\.gz)?)$/i.test(file)) findings.push([file, 'private-file']);
  const absolute = path.join(root, file);
  if (!fs.existsSync(absolute) || /(?:package-lock\.json|\.(?:png|jpg|ico|woff2?|ttf|pdf))$/i.test(file)) continue;
  const content = fs.readFileSync(absolute, 'utf8');
  for (const [name, pattern] of rules) if (pattern.test(content)) findings.push([file, name]);
  const assignedSecrets = /\b(?:JWT_SECRET|NEXTAUTH_SECRET|GOOGLE_CLIENT_SECRET)\b["']?\s*[:=]\s*["']([^"'\r\n]{16,})["']/g;
  for (const match of content.matchAll(assignedSecrets)) {
    if (!/(?:test|example|placeholder|change.?me|\.repeat\(|process\.env)/i.test(match[1]) && !/(?:^|\/)tests?\//.test(file)) findings.push([file, 'hardcoded-server-secret']);
  }
}
function inspectPublic(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) inspectPublic(absolute);
    else if (/(?:^\.env|\.(?:pem|key|p12|pfx|dump|bak|map|archive(?:\.gz)?|bson(?:\.gz)?)$|^(?:db|database|backup)\.json$)/i.test(entry.name)) findings.push([path.relative(root, absolute), 'public-private-file']);
  }
}
inspectPublic(path.join(root, 'frontend/public'));
for (const [file, rule] of findings) console.error(`${file}: ${rule} (valor oculto)`);
if (findings.length) process.exitCode = 1;
else console.log(`Seguridad: ${files.length} archivos revisados; sin claves reconocidas ni archivos privados versionados.`);
