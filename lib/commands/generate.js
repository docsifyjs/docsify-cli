'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')
const {cwd, exists} = require('../util')
const logger = require('../util/logger')

const ignoredFiles = new Set(['_navbar.md', '_coverpage.md', '_sidebar.md'])
const ignoredDirectories = new Set(['.git', 'node_modules'])

module.exports = function (directory, sidebar = '_sidebar.md', options = {}) {
  const root = cwd(directory)
  const sidebarPath = path.join(root, sidebar)

  if (!exists(root)) {
    return fail(`${root} directory does not exist.`)
  }

  const existing = exists(sidebarPath)
  if (existing && !options.overwrite) {
    return fail(`The sidebar file '${sidebar}' already exists.`)
  }

  try {
    // Match the on-disk spelling even on case-insensitive filesystems.
    const output = existing && path.relative(fs.realpathSync.native(root), fs.realpathSync.native(sidebarPath))
    const content = renderDirectory(root, output)
    fs.writeFileSync(sidebarPath, content, {flag: options.overwrite ? 'w' : 'wx'})
  } catch (err) {
    return fail(`Couldn't generate the sidebar file, error: ${err.message}`)
  }

  logger.success(`Successfully generated the sidebar file '${sidebar}'.`)
  return true
}

function fail(message) {
  logger.error(message)
  process.exitCode = 1
  return false
}

function renderDirectory(root, output, directory = '', indent = '') {
  const entries = fs.readdirSync(path.join(root, directory), {withFileTypes: true})
  entries.sort((a, b) => a.name < b.name ? -1 : 1)

  let content = ''
  let previousWasGroup = false
  for (const entry of entries) {
    const {name} = entry
    const file = path.join(directory, name)
    let item

    if (entry.isDirectory()) {
      if (ignoredDirectories.has(name)) {
        continue
      }

      const children = renderDirectory(root, output, file, indent + '  ')
      if (!children) {
        continue
      }

      item = `${indent}- ${formatLabel(name)}${os.EOL}${children}`
    } else {
      if (!entry.isFile() || path.extname(name) !== '.md' || ignoredFiles.has(name) || file === output) {
        continue
      }

      const label = formatLabel(path.basename(name, '.md'))
      item = `${indent}- [${label}](${formatLink(file)})${os.EOL}`
    }

    // Keep a blank line around top-level groups, as in existing sidebars.
    if (!indent && content && (previousWasGroup || entry.isDirectory())) {
      content += os.EOL
    }

    content += item
    previousWasGroup = entry.isDirectory()
  }

  return content
}

function formatLink(file) {
  return file.split(path.sep).map(encodeURIComponent).join('/')
    .replace(/\(/g, '%28').replace(/\)/g, '%29')
}

function formatLabel(name) {
  return name.replace(/\b\w/g, char => char.toUpperCase())
    .replace(/[-_]/g, ' ')
    .replace(/[[\]\\*`<>~]/g, '\\$&')
}
