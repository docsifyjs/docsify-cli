'use strict'

const serveStatic = require('serve-static')
const connect = require('connect')
const livereload = require('connect-livereload')
const history = require('connect-history-api-fallback')
const lrserver = require('livereload')
const open = require('open')
const chalk = require('chalk')
const logger = require('../util/logger')
const {exists, isInNodeModules, resolve} = require('../util')
const getPort = require('get-port')

module.exports = function (
  path,
  openInBrowser,
  port,
  host,
  livereloadPort,
  indexName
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
      server.use(history({index: '/' + indexFileName}))
      server.use(serveStatic(path, {index: indexName}))
      server.listen(port, host)
      lrserver
        .createServer({
          extraExts: ['md'],
          exclusions: [file => isInNodeModules(path, file)],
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
