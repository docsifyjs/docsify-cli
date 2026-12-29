const test = require('ava')
const validateVersions = require('../tools/check-release')

const pkg = {version: '5.0.0', dependencies: {docsify: '^5.1.0'}}

test('chooses the npm tag from the CLI version independently of docsify', t => {
  t.is(validateVersions('5.0.1', '5.1.0', pkg), 'latest')
  t.is(validateVersions('5.2.0-rc.1', '5.1.0', pkg), 'rc')
  t.is(validateVersions('5.2.0-beta.1', '6.0.0-rc.1', pkg), 'beta')
  t.is(validateVersions('5.2.0-alpha.1', '5.1.0', pkg), 'next')
})

test('rejects empty inputs, ranges, tags and non-canonical release versions', t => {
  for (const value of [undefined, '', ' ', 'latest', 'v6.0.0', '^6.0.0', '6.0', '6.0.0+build']) {
    t.throws(() => validateVersions(value, '5.1.0', pkg), {message: /exact version/})
    t.throws(() => validateVersions('5.0.1', value, pkg), {message: /exact docsify_version/})
  }
})

test('prevents duplicate CLI versions and downgrades of either package', t => {
  t.throws(() => validateVersions('5.0.0', '5.1.0', pkg), {message: /newer/})
  t.throws(() => validateVersions('4.9.0', '5.1.0', pkg), {message: /newer/})
  t.throws(() => validateVersions('5.0.1', '5.1.0-rc.1', pkg), {message: /at least/})
})
