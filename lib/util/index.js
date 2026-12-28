'use strict'

const fs = require('fs')
const {dirname, relative, resolve} = require('path')

exports.resolve = resolve

exports.isInNodeModules = (root, file) =>
  /(^|[\\/])node_modules([\\/]|$)/.test(relative(root, file))

exports.cwd = function (path) {
  return resolve(process.cwd(), path || '.')
}

exports.pwd = function (path) {
  return resolve(dirname(__dirname), path)
}

exports.exists = function (path) {
  if (fs.existsSync(path)) {
    return path
  }

  return undefined
}

exports.pkg = function () {
  return exports.exists(exports.cwd('package.json')) ?
    require(exports.cwd('package.json')) :
    {}
}

exports.read = function (path) {
  return fs.readFileSync(path, 'utf-8').toString()
}
