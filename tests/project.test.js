const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('the Xcode project includes every extension file', () => {
  const project = read('Ultrawide Experience/Ultrawide Experience.xcodeproj/project.xcproj');
  const missing = fs.readdirSync(path.join(root, 'extension'))
    .filter((name) => !name.startsWith('.') && !project.includes(`"../../extension/${name}"`));
  assert.deepEqual(missing, []);
});

test('every version number matches', () => {
  const { version } = JSON.parse(read('package.json'));
  const project = read('Ultrawide Experience/Ultrawide Experience.xcodeproj/project.xcproj');
  const appVersions = [...project.matchAll(/"MARKETING_VERSION": "([^"]+)"/g)].map((match) => match[1]);
  assert.equal(JSON.parse(read('extension/manifest.json')).version, version);
  assert.ok(appVersions.length > 0);
  assert.deepEqual([...new Set(appVersions)], [version]);
});

test('the changelog covers the current version', () => {
  const { version } = JSON.parse(read('package.json'));
  assert.ok(read('CHANGELOG.md').split('\n').includes(`## ${version}`), `no section for ${version}`);
});

test('every icon named in the manifest exists', () => {
  const { icons, action } = JSON.parse(read('extension/manifest.json'));
  const missing = [...Object.values(icons), ...Object.values(action.default_icon)]
    .filter((file) => !fs.existsSync(path.join(root, 'extension', file)));
  assert.deepEqual(missing, []);
});
