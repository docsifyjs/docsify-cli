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

module.exports = function (
  path,
  openInBrowser,
  port,
  host,
  livereloadPort,
  indexName,
  dotfiles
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

      const server = connect()
      server.use(
        livereload({
          port: livereloadPort
        })
      )

      const index = '/' + indexFileName
      const serveFiles = serveStatic(path, {
        index: indexName,
        dotfiles: dotfiles ? 'allow' : undefined
      })
      server.use(history({index}))
      server.use(serveFiles)

      // A dotted page name looks like a file. Only retry explicit HTML
      // navigations so missing Markdown and assets (Accept: */*) stay 404.
      server.use(history({
        index,
        disableDotRule: true,
        htmlAcceptHeaders: ['text/html'],
        rewrites: [{from: /\/\.[^/]*$/, to: ({request}) => request.url}]
      }))
      server.use((req, res, next) => req.url === index ? serveFiles(req, res, next) : next())

      server.listen(port, host)
      lrserver
        .createServer({
          extraExts: ['md'],
          exclusions: ['node_modules/'],
          port: livereloadPort
        })
        .watch(path)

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
