const test = require('ava')
const fs = require('fs')
const path = require('path')
const {ENTER} = require('cli-prompts-test')

const {run, runPromptWithAnswers} = require('../helpers/test-utils.js')
const {docsifyCdnVersion} = require('../../lib/util')
const {dependencies} = require('../../package.json')

const genPath = path.join(__dirname, 'init-cmd')
const docsPath = path.join(genPath, 'docs')

test.before('create temp directory', () => {
  // Cleanup if the directory already exists
  if (fs.existsSync(genPath)) {
    fs.rmSync(genPath, {recursive: true})
  }

  fs.mkdirSync(genPath)
})

test.after.always('cleanup', () => {
  fs.rmSync(genPath, {recursive: true})
})

test('uses the docsify major for stable releases and the full version for prereleases', t => {
  t.is(docsifyCdnVersion('^6.1.2'), '6')
  t.is(docsifyCdnVersion('^5.1.0-rc.3'), '5.1.0-rc.3')
  t.is(docsifyCdnVersion('^v5.0.0-beta.1'), '5.0.0-beta.1')
})

test('generates docs directory', t => {
  const {exitCode} = run(['init', 'docs'], {cwd: genPath})

  // Assert for exit code
  t.is(exitCode, 0)

  // Check for existence
  t.true(fs.existsSync(path.join(docsPath, 'README.md')))
  const html = fs.readFileSync(path.join(docsPath, 'index.html'), 'utf8')
  const version = docsifyCdnVersion(dependencies.docsify)
  t.true(html.includes(`docsify@${version}/dist/themes/core.min.css`))
  t.true(html.includes(`docsify@${version}"`))
})

test('--rc overrides the docsify dependency for CDN assets', t => {
  run(['init', 'preview', '--rc'], {cwd: genPath})
  const html = fs.readFileSync(path.join(genPath, 'preview/index.html'), 'utf8')
  t.true(html.includes('docsify@rc/dist/themes/core.min.css'))
  t.true(html.includes('docsify@rc"'))
})

test('init --local copies all referenced assets when overwriting a directory', async t => {
  const localPath = path.join(genPath, 'local')
  fs.mkdirSync(localPath)
  const {exitCode} = await runPromptWithAnswers(
    ['init', 'local', '--local'],
    ['y', ENTER],
    genPath
  )
  t.is(exitCode, 0)
  const html = fs.readFileSync(path.join(localPath, 'index.html'), 'utf8')
  const assets = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  t.is(assets.length, 3)
  for (const [, asset] of assets) {
    t.true(fs.statSync(path.join(localPath, asset)).size > 0, asset)
  }
})
