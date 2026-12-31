const test = require('ava')
const {spawn} = require('child_process')
const {once} = require('events')
const fs = require('fs')
const net = require('net')
const os = require('os')
const path = require('path')
const {createInterface} = require('readline')
const getPort = require('get-port')
const WebSocket = require('ws')

const cli = path.resolve(__dirname, '../../bin/docsify')

async function serve(t, ...args) {
  t.timeout(15000)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'docsify-serve-'))
  fs.writeFileSync(path.join(dir, 'index.html'), '<body>Docs</body>')
  // Poll for changes even on hosts where native file events are unavailable.
  const child = spawn(process.execPath, ['--no-addons', cli, 'serve', dir, '-H', '127.0.0.1', ...args], {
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
      const response = await fetch(url, {headers: {accept: 'text/html'}})
      const html = await response.text()
      return {dir, url, html}
    }
  }

  throw new Error('Server exited before listening')
}

async function connect(t, url) {
  const socket = new WebSocket(url.replace(/^http/, 'ws') + '/livereload')
  t.teardown(() => socket.terminate())
  await once(socket, 'open')
  socket.send(JSON.stringify({command: 'hello'}))
  const [message] = await once(socket, 'message')
  t.is(JSON.parse(message).command, 'hello')
  return socket
}

test('serves nested indexes before falling back to the history router', async t => {
  const {dir, url, html} = await serve(t, '-p', '0')
  const nested = path.join(dir, 'a', 'b')
  fs.mkdirSync(nested, {recursive: true})
  fs.writeFileSync(path.join(nested, 'index.html'), '<body>Nested docs</body>')
  const options = {headers: {accept: 'text/html'}, redirect: 'manual'}

  const response = await fetch(url + '/a/b/?lang=en', options)
  const page = await response.text()
  t.is(response.status, 200)
  t.true(page.includes('Nested docs'))
  t.true(page.includes('src="/livereload.js?snipver=1"'))

  const routes = ['/a/', '/a/b', '/missing/page']
  await Promise.all(routes.map(async route => {
    const fallback = await fetch(url + route, options)
    t.is(fallback.status, 200, route)
    t.is(await fallback.text(), html, route)
  }))
})

test('serves the LiveReload script and WebSocket on the site port', async t => {
  const {dir, url, html} = await serve(t, '-p', '0')
  t.true(html.includes('src="/livereload.js?snipver=1"'))
  const script = await fetch(url + '/livereload.js?snipver=1')
  t.is(script.status, 200)
  t.regex(script.headers.get('content-type'), /javascript/)
  const socket = await connect(t, url)
  const event = once(socket, 'message')
  fs.writeFileSync(path.join(dir, 'README.md'), '# Updated')
  const [message] = await event
  const reload = JSON.parse(message)
  t.is(reload.command, 'reload')
  t.is(path.basename(reload.path), 'README.md')
})

test('keeps LiveReload on a separate port when -P is set', async t => {
  const port = await getPort()
  const {html} = await serve(t, '-p', '0', '-P', String(port))
  const address = `127.0.0.1:${port}`
  t.true(html.includes(`src="//${address}/livereload.js?snipver=1"`))
  await connect(t, 'http://' + address)
})

test('shares the fallback port when the requested port is busy', async t => {
  const busy = net.createServer().listen(0, '127.0.0.1')
  t.teardown(() => busy.close())
  await once(busy, 'listening')
  const port = String(busy.address().port)
  const {url} = await serve(t, '-p', port)
  t.not(new URL(url).port, port)
  await connect(t, url)
})
