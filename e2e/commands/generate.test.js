const test = require('ava')
const fs = require('fs')
const os = require('os')
const path = require('path')

const {run} = require('../helpers/test-utils.js')

test.beforeEach(t => {
  t.context.cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'docsify-generate-'))
})

test.afterEach.always(t => {
  fs.rmSync(t.context.cwd, {recursive: true, force: true})
})

function createFiles(cwd, files) {
  for (const file of files) {
    const target = path.join(cwd, file)
    fs.mkdirSync(path.dirname(target), {recursive: true})
    fs.writeFileSync(target, '')
  }
}

test('generates a sidebar and protects existing content by default', t => {
  const {cwd} = t.context
  const sidebar = path.join(cwd, 'docs', '_sidebar.md')
  run(['init', 'docs'], {cwd})
  const {stdout} = run(['generate', 'docs'], {cwd})
  t.is(stdout, 'Successfully generated the sidebar file \'_sidebar.md\'.')
  t.is(fs.readFileSync(sidebar, 'utf8'), `- [README](README.md)${os.EOL}`)

  fs.writeFileSync(sidebar, 'Manual navigation')
  const {exitCode, stderr} = run(['generate', 'docs'], {cwd, reject: false})
  t.is(exitCode, 1)
  t.is(stderr, 'The sidebar file \'_sidebar.md\' already exists.')
  t.is(fs.readFileSync(sidebar, 'utf8'), 'Manual navigation')
})

test('preserves nested groups, README pages and duplicate page names', t => {
  const {cwd} = t.context
  createFiles(cwd, [
    'README.md',
    'guide/README.md',
    'guide/api/v1/getting-started.md',
    'guide/cli/getting-started.md',
    'reference/README.md',
    'tips.md'
  ])

  run(['generate'], {cwd})
  t.is(fs.readFileSync(path.join(cwd, '_sidebar.md'), 'utf8'), [
    '- [README](README.md)',
    '',
    '- Guide',
    '  - [README](guide/README.md)',
    '  - Api',
    '    - V1',
    '      - [Getting Started](guide/api/v1/getting-started.md)',
    '  - Cli',
    '    - [Getting Started](guide/cli/getting-started.md)',
    '',
    '- Reference',
    '  - [README](reference/README.md)',
    '',
    '- [Tips](tips.md)',
    ''
  ].join(os.EOL))
})

test('escapes Markdown labels and encodes link segments', t => {
  const {cwd} = t.context
  createFiles(cwd, ['user guide/安装 [v1] #1.md'])
  run(['generate'], {cwd})
  t.is(fs.readFileSync(path.join(cwd, '_sidebar.md'), 'utf8'), [
    '- User Guide',
    '  - [安装 \\[V1\\] #1](user%20guide/%E5%AE%89%E8%A3%85%20%5Bv1%5D%20%231.md)',
    ''
  ].join(os.EOL))
})

test('overwrites only the selected sidebar and never links it to itself', t => {
  const {cwd} = t.context
  createFiles(cwd, ['_sidebar.md', 'guide/menu.md', 'intro.md'])
  const original = path.join(cwd, '_sidebar.md')
  fs.writeFileSync(original, 'Manual navigation')
  const sidebar = path.join(cwd, 'menu.md')
  run(['g', '-s', 'menu.md'], {cwd})
  const first = fs.readFileSync(sidebar, 'utf8')
  t.true(first.includes('[Menu](guide/menu.md)'))
  t.false(first.includes('_sidebar.md'))

  // Alternate casing identifies the same output on case-insensitive filesystems.
  const alias = fs.existsSync(path.join(cwd, 'Menu.md')) ? './Menu.md' : './menu.md'
  run(['g', '-s', alias, '-o'], {cwd})
  t.is(fs.readFileSync(sidebar, 'utf8'), first)
  createFiles(cwd, ['new.md'])
  run(['generate', '--sidebar', 'menu.md', '--overwrite'], {cwd})
  t.is(fs.readFileSync(sidebar, 'utf8'), first + `- [New](new.md)${os.EOL}`)
  t.is(fs.readFileSync(original, 'utf8'), 'Manual navigation')
})

test('omits empty groups, reserved files, dependencies and Git metadata', t => {
  const {cwd} = t.context
  fs.mkdirSync(path.join(cwd, 'empty'))
  createFiles(cwd, [
    'assets/logo.png',
    'guide/_sidebar.md',
    'guide/_navbar.md',
    '_coverpage.md',
    '.git/README.md',
    'guide/node_modules/package/README.md'
  ])
  run(['generate'], {cwd})
  t.is(fs.readFileSync(path.join(cwd, '_sidebar.md'), 'utf8'), '')
})

test('reports missing directories and read or write errors without success', t => {
  const {cwd} = t.context
  createFiles(cwd, ['page.md'])
  for (const args of [['missing'], ['page.md'], ['--sidebar', 'missing/menu.md']]) {
    const {exitCode, stdout, stderr} = run(['generate', ...args], {cwd, reject: false})
    t.is(exitCode, 1)
    t.is(stdout, '')
    t.truthy(stderr)
  }
})
