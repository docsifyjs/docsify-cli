const test = require('ava')
const {spawn} = require('child_process')
const {once} = require('events')
const fs = require('fs')
const os = require('os')
const path = require('path')
const {createInterface} = require('readline')
const {run} = require('../helpers/test-utils.js')

const cli = path.resolve(__dirname, '../../bin/docsify')
const navigation = {headers: {accept: 'text/html'}, redirect: 'manual'}

async function serve(t, ...options) {
  t.timeout(15000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docsify-base-path-'))
  fs.mkdirSync(path.join(dir, 'a/b'), {recursive: true})
  fs.mkdirSync(path.join(dir, 'empty'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<body>Root</body>')
  fs.writeFileSync(path.join(dir, 'a/b/index.html'), '<body>Nested</body>')
  fs.writeFileSync(path.join(dir, 'home.html'), '<body>Custom</body>')
  fs.writeFileSync(path.join(dir, 'a/b/home.html'), '<body>Custom nested</body>')
  fs.writeFileSync(path.join(dir, 'README.md'), '# Welcome')

  const args = [cli, 'serve', dir, '-H', '127.0.0.1', '-p', '0', '-P', '0', ...options]
  const child = spawn(process.execPath, ['--no-addons', ...args], {
    env: {...process.env, CHOKIDAR_USEPOLLING: '1', FORCE_COLOR: '0'},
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
    if (line.startsWith('Listening at ')) {
      return new URL(line.slice('Listening at '.length))
    }
  }

  throw new Error('Server exited before listening')
}

test('serves directory indexes before the History fallback without a base path', async t => {
  const url = await serve(t)
  t.is(url.pathname, '/')
  const nested = await fetch(new URL('a/b/', url), navigation)
  t.is(nested.status, 200)
  t.true((await nested.text()).includes('<body>Nested'))
  const fallback = await fetch(new URL('empty/', url), navigation)
  t.true((await fallback.text()).includes('<body>Root'))
})

test('redirects to the base path and preserves the query string', async t => {
  const url = await serve(t, '--base-path', 'my-project')
  t.is(url.pathname, '/my-project/')
  await Promise.all(['/', '/my-project'].map(async route => {
    const response = await fetch(url.origin + route + '?id=hello', navigation)
    t.is(response.status, 302)
    t.is(response.headers.get('location'), '/my-project/?id=hello')
  }))

  const nested = await fetch(new URL('a/b', url), navigation)
  t.is(nested.headers.get('location'), '/my-project/a/b/')
})

test('serves files and History routes only under the configured prefix', async t => {
  const url = await serve(t, '--base-path', '/my-project/')
  t.is(url.pathname, '/my-project/')
  const root = await fetch(url, navigation)
  const html = await root.text()
  t.true(html.includes('<body>Root'))
  t.true(html.includes('/livereload.js'))
  const guide = await fetch(new URL('guide', url), navigation)
  t.is(await guide.text(), html)
  const markdown = await fetch(new URL('README.md', url))
  t.is(await markdown.text(), '# Welcome')

  const missing = ['/other/', '/README.md', '/my-project-other/', '/my-project.test/', '/my-project/missing.js']
  await Promise.all(missing.map(async route => {
    const response = await fetch(url.origin + route, navigation)
    t.is(response.status, 404, route)
  }))
})

test('uses the custom index for nested directories and History routes', async t => {
  const url = await serve(t, '--base-path', '/docs/v1/', '-i', 'home.html')
  t.is(url.pathname, '/docs/v1/')
  const nested = await fetch(new URL('a/b/', url), navigation)
  t.true((await nested.text()).includes('<body>Custom nested'))
  const guide = await fetch(new URL('guide', url), navigation)
  t.true((await guide.text()).includes('<body>Custom<'))
})

test('rejects parent segments in the base path', t => {
  const result = run(['serve', 'docs', '--base-path', '../docs'], {reject: false, timeout: 5000})
  t.is(result.exitCode, 1)
  t.true(result.stderr.includes('Invalid --base-path'))
})
