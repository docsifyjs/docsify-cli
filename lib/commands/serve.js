'use strict'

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

function normalizeBasePath(value) {
  return value.split('/').filter(Boolean).map(segment => {
    const name = decodeURIComponent(segment)
    if (name === '.' || name === '..' || /[\\/?#]/.test(name)) {
      throw new Error('Invalid --base-path')
    }

    return '/' + encodeURIComponent(name)
  }).join('')
}

function mountSite(prefix) {
  return (req, res, next) => {
    const [pathname] = req.url.split('?')
    if (pathname === '/' || pathname === prefix) {
      res.writeHead(302, {Location: prefix + '/' + req.url.slice(pathname.length)})
      res.end()
      return
    }

    if (!pathname.startsWith(prefix + '/')) {
      res.statusCode = 404
      res.end('Not Found')
      return
    }

    // Keep originalUrl intact for directory redirects from serve-static.
    req.url = req.url.slice(prefix.length)
    next()
  }
}

module.exports = function (
  path,
  openInBrowser,
  port,
  host,
  livereloadPort,
  indexName,
  basePath = '/'
) {
  getPort({port})
    .then(p => {
      port = p
      return getPort({port: livereloadPort})
    })
    .then(p => {
      livereloadPort = p
    })
    .then(_ => {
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

      const prefix = normalizeBasePath(basePath)
      const server = connect()
      if (prefix) {
        server.use(mountSite(prefix))
      }

      server.use(
        livereload({
          port: livereloadPort
        })
      )
      // Serve real files and directory indexes before falling back to the SPA.
      const index = '/' + indexFileName
      const files = serveStatic(path, {index: indexFileName})
      server.use(files)
      server.use(history({index}))
      server.use((req, res, next) => req.url === index ? files(req, res, next) : next())

      lrserver
        .createServer({
          extraExts: ['md'],
          exclusions: ['node_modules/'],
          port: livereloadPort
        })
        .watch(path)

      const url = `http://${host}:${port}${prefix}/`
      server.listen(port, host, () => {
        if (openInBrowser) {
          open(url)
        }

        const msg =
          '\nServing ' +
          chalk.green(path) +
          ' now.\n' +
          'Listening at ' +
          chalk.green(url) +
          '\n'
        console.log(msg)
      })
    })
    .catch(err => {
      logger.error(err.message)
      process.exitCode = 1
    })
}
