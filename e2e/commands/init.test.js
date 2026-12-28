const test = require('ava')
const fs = require('fs')
const path = require('path')
const {ENTER} = require('cli-prompts-test')

const {run, runPromptWithAnswers} = require('../helpers/test-utils.js')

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

test('generates docs directory', t => {
  const {exitCode} = run(['init', 'docs'], {cwd: genPath})

  // Assert for exit code
  t.is(exitCode, 0)

  // Check for existence
  t.true(fs.existsSync(path.join(docsPath, 'README.md')))
  t.true(fs.existsSync(path.join(docsPath, 'index.html')))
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
