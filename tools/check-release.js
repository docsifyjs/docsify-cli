'use strict'

const {execFileSync} = require('node:child_process')
const semver = require('semver')

function validateVersions(version, docsifyVersion, pkg) {
  for (const [name, value] of Object.entries({version, docsify_version: docsifyVersion})) {
    if (!value || semver.valid(value) !== value) {
      throw new Error(`Enter an exact ${name} without a v prefix, range or build metadata.`)
    }
  }

  if (!semver.gt(version, pkg.version)) {
    throw new Error(`docsify-cli must be newer than ${pkg.version}.`)
  }

  const minimum = semver.minVersion(pkg.dependencies.docsify)
  if (semver.lt(docsifyVersion, minimum)) {
    throw new Error(`docsify must be at least ${minimum}.`)
  }

  const prerelease = semver.prerelease(version)
  if (!prerelease) {
    return 'latest'
  }

  return ['rc', 'beta'].includes(prerelease[0]) ? prerelease[0] : 'next'
}

if (require.main === module) {
  const {VERSION: version, DOCSIFY_VERSION: docsifyVersion} = process.env
  const tag = validateVersions(version, docsifyVersion, require('../package.json'))
  if (execFileSync('git', ['tag', '--list', `v${version}`]).length) {
    throw new Error(`Git tag v${version} already exists.`)
  }

  const published = JSON.parse(execFileSync('npm', ['view', 'docsify-cli', 'versions', '--json']))
  if (published.includes(version)) {
    throw new Error(`docsify-cli@${version} is already published.`)
  }

  console.log(`dist-tag=${tag}`)
}

module.exports = validateVersions
