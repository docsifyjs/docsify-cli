'use strict'

const fs = require('fs')
const http = require('http')
const {once} = require('events')
const serveStatic = require('serve-static')
const connect = require('connect')
const livereload = require('connect-livereload')
const history = require('connect-history-api-fallback')
const lrserver = require('livereload')
const open = require('open')
const chalk = require('chalk')
const logger = require('../util/logger')
const {exists, resolve} = require('../util')
const getPort = require('get-port')

function useSharedLiveReload(app) {
  // The forwarded port can differ from the listen port. The client also
  // defaults to 35729 when the browser omits the standard HTTP(S) port.
  const client = `window.LiveReloadOptions = Object.assign({
    host: location.hostname,
    port: location.port || (location.protocol === 'https:' ? 443 : 80),
    https: location.protocol === 'https:',
    snipver: 1
  }, window.LiveReloadOptions);
` + fs.readFileSync(require.resolve('livereload-js'), 'utf8')

  app.use('/livereload.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript')
    res.end(client)
  })
  app.use(livereload({src: '/livereload.js?snipver=1'}))
}

module.exports = function (
  path,
  openInBrowser,
  port,
  host,
  livereloadPort,
  indexName
) {
  return getPort({port, host})
    .then(async p => {
      port = p
      path = resolve(path || '.')
      const indexFileName = indexName || 'index.html'
      const indexFile = resolve(path, indexFileName)

      if (!exists(indexFile)) {
        const msg =
          '\nNo docs found ' +
          indexFile +
          '\nPlease run ' +
          chalk.green('docsify init') +
          ' first.\n'
        console.log(msg)
        process.exit(0)
      }

      const app = connect()
      const server = http.createServer(app)
      const options = {extraExts: ['md'], exclusions: ['node_modules/']}

      if (livereloadPort === undefined) {
        useSharedLiveReload(app)
        // LiveReload calls server.listen(options.port) and attaches WebSockets.
        options.server = server
        options.port = {port, host}
      } else {
        options.port = await getPort({port: livereloadPort === port ? 0 : livereloadPort})
        app.use(livereload({port: options.port}))
        server.listen(port, host)
      }

      const serveFiles = serveStatic(path, {index: indexName})
      // Try directory indexes first without redirecting history routes like /guide.
      app.use((req, res, next) => {
        if (req.url.split('?', 1)[0].endsWith('/')) {
          return serveFiles(req, res, next)
        }

        next()
      })
      app.use(history({index: '/' + indexFileName}))
      app.use(serveFiles)
      lrserver.createServer(options).watch(path)
      await once(server, 'listening')

      if (openInBrowser) {
        open(`http://${host}:${port}`)
      }

      const msg =
        '\nServing ' +
        chalk.green(`${path}`) +
        ' now.\n' +
        'Listening at ' +
        chalk.green(`http://${host}:${port}`) +
        '\n'
      console.log(msg)
    })
    .catch(err => {
      logger.error(err.message)
    })
}
