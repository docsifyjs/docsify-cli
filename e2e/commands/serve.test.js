const test = require('ava')
const {spawn} = require('child_process')
const {once} = require('events')
const fs = require('fs')
const os = require('os')
const path = require('path')
const {createInterface} = require('readline')
const {setTimeout: delay} = require('timers/promises')

const cli = path.resolve(__dirname, '../../bin/docsify')

// The CLI can log the URL before the HTTP server finishes binding.
async function fetchIndex(url, retries = 20) {
  try {
    return await fetch(url, {headers: {accept: 'text/html'}})
  } catch (error) {
    if (error.cause?.code !== 'ECONNREFUSED' || retries === 0) {
      throw error
    }

    await delay(50)
    return fetchIndex(url, retries - 1)
  }
}

async function serve(t, ...args) {
  t.timeout(15000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docsify-serve-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<body>Docs</body>')
  fs.writeFileSync(path.join(dir, 'custom.html'), '<body>Custom</body>')
  // Poll for changes even on hosts where native file events are unavailable.
  const child = spawn(process.execPath, ['--no-addons', cli, 'serve', dir, '-H', '127.0.0.1', '-P', '0', ...args], {
    env: {...process.env, CHOKIDAR_USEPOLLING: '1'},
    stdio: ['ignore', 'pipe', 'inherit']
  })
  t.teardown(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill()
      await once(child, 'exit')
    }

    fs.rmSync(dir, {recursive: true, force: true})
  })

  for await (const line of createInterface({input: child.stdout})) {
    const match = line.match(/Listening at .*?(http:\/\/127\.0\.0\.1:\d+)/)
    if (match) {
      const url = match[1]
      const response = await fetchIndex(url)
      const html = await response.text()
      return {dir, url, html}
    }
  }

  throw new Error('Server exited before listening')
}

test('serves history routes with dots in the page name and preserves their Markdown', async t => {
  const {dir, url, html} = await serve(t, '-p', '0')
  const route = '/3.AsPhpLibrary/5.Votes/2.VotesTags'
  const file = path.join(dir, route + '.md')
  fs.mkdirSync(path.dirname(file), {recursive: true})
  fs.writeFileSync(file, '# Votes')
  const navigation = {headers: {accept: 'text/html,application/xhtml+xml,*/*;q=0.8'}}

  const pages = [route, route + '?id=votes', '/3.AsPhpLibrary/5.Votes/guide']
  await Promise.all(pages.map(async page => {
    const response = await fetch(url + page, navigation)
    t.is(response.status, 200, page)
    t.is(await response.text(), html, page)
  }))

  const markdown = await fetch(url + route + '.md')
  t.is(await markdown.text(), '# Votes')
})

test('prefers existing files over the custom index for HTML requests', async t => {
  const {url, html} = await serve(t, '-p', '0', '-i', 'custom.html')
  const navigation = {headers: {accept: 'text/html'}}
  t.true(html.includes('<body>Custom'))
  const page = await fetch(url + '/guide.v2', navigation)
  t.is(await page.text(), html)
  const other = await fetch(url + '/index.html', navigation)
  t.true((await other.text()).includes('<body>Docs'))
})

test('does not fall back for missing resources', async t => {
  const {url} = await serve(t, '-p', '0')
  const resources = ['/missing.md', '/missing.js', '/missing.css', '/missing.png']
  await Promise.all(resources.map(async resource => {
    const response = await fetch(url + resource)
    t.is(response.status, 404, resource)
  }))
})

async function checkHiddenDotfiles(t, ...args) {
  const {dir, url} = await serve(t, '-p', '0', ...args)
  fs.writeFileSync(path.join(dir, '.prettierrc.yaml'), 'singleQuote: true')
  const include = await fetch(url + '/.prettierrc.yaml')
  t.is(include.status, 404)
  const hidden = await fetch(url + '/.prettierrc.yaml', {headers: {accept: 'text/html'}})
  t.is(hidden.status, 404)
}

test('ignores dotfiles by default', checkHiddenDotfiles)
test('ignores dotfiles with --no-dotfiles', checkHiddenDotfiles, '--no-dotfiles')
test('ignores dotfiles with --dotfiles=false', checkHiddenDotfiles, '--dotfiles=false')

test('--dotfiles serves existing dotfiles and keeps missing ones as 404s', async t => {
  const {dir, url} = await serve(t, '-p', '0', '--dotfiles')
  const config = 'singleQuote: true\n'
  fs.mkdirSync(path.join(dir, 'guides'))
  fs.writeFileSync(path.join(dir, 'guides', '.prettierrc.yaml'), config)
  fs.writeFileSync(path.join(dir, '.nojekyll'), '')

  const include = await fetch(url + '/guides/.prettierrc.yaml')
  t.is(include.status, 200)
  t.is(await include.text(), config)
  const empty = await fetch(url + '/.nojekyll')
  t.is(empty.status, 200)
  t.is(await empty.text(), '')

  const navigation = {headers: {accept: 'text/html'}}
  const direct = await fetch(url + '/guides/.prettierrc.yaml', navigation)
  t.is(await direct.text(), config)
  const missing = await fetch(url + '/guides/.missing', navigation)
  t.is(missing.status, 404)
})
