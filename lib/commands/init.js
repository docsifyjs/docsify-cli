'use strict'

const fs = require('fs')
const {dirname} = require('path')
const cp = require('cp-file').sync
const chalk = require('chalk')
const semver = require('semver')
const {version: cliVersion} = require('../../package.json')
const logger = require('../util/logger')
const {prompt, MultiSelect} = require('enquirer')
const {cwd, exists, pkg, pwd, read, resolve} = require('../util')

const replace = function (file, tpl, replace) {
  fs.writeFileSync(file, read(file).replace(tpl, replace), 'utf-8')
}

const replaceAll = function (file, tpl, replace) {
  fs.writeFileSync(file, read(file).replaceAll(tpl, replace), 'utf-8')
}

// eslint-disable-next-line
module.exports = async function (path = '', local, rcMode, theme, plugins) {
  const msg =
    '\n' +
    chalk.green('Initialization succeeded!') +
    ' Please run ' +
    chalk.inverse(`docsify serve ${path}`) +
    '\n'

  const cwdPath = cwd(path || '.')

  if (exists(cwdPath)) {
    logger.error(`${path || '.'} already exists.`)

    let answer = {}
    try {
      answer = await prompt({
        type: 'confirm',
        name: 'rewrite',
        symbols: {
          separator: ''
        },
        message: 'Are you sure you want to rewrite it?'
      })
    } catch (err) {
      err && logger.error(err)
      process.exit(1)
    }

    if (!answer.rewrite) {
      return
    }
  }

  await createFile(cwdPath, local, rcMode, theme, plugins)
  console.log(msg)
}

async function createFile(path, local, rcMode, theme, plugins) {
  const target = file => resolve(path, file)
  const readme = exists(cwd('README.md')) || pwd('template/README.md')
  let main = pwd('template/index.html')

  if (local) {
    main = pwd('template/index.local.html')

    // Prefer the project's Docsify, then fall back to the CLI's dependency.
    const vendor = dirname(require.resolve('docsify/package.json', {
      paths: [process.cwd(), __dirname]
    }))

    cp(resolve(vendor, 'dist/docsify.min.js'), target('vendor/docsify.js'))
    cp(resolve(vendor, 'dist/themes/core.css'), target('vendor/themes/core.css'))
    cp(
      resolve(vendor, `dist/themes/addons/${theme}.css`),
      target(`vendor/themes/addons/${theme}.css`)
    )
  }

  const filename = 'index.html'

  cp(readme, target('README.md'))
  cp(main, target(filename))
  cp(pwd('template/.nojekyll'), target('.nojekyll'))

  if (pkg.name) {
    replace(
      target(filename),
      'Document',
      pkg.name + (pkg.description ? ' - ' + pkg.description : '')
    )
    replace(target(filename), 'name: \'\',', `name: '${pkg.name}',`)
  }

  if (pkg.description) {
    replace(target(filename), 'Description', pkg.description)
  }

  if (pkg.repository) {
    const repo = (pkg.repository.url || pkg.repository)
      .replace(/\.git$/g, '')
      .replace(/^git\+/g, '')
    replace(target(filename), 'repo: \'\'', `repo: '${repo}'`)
  }

  let resourceVersion = 'rc'

  if (!rcMode) {
    const {major, prerelease = [], version} = semver.parse(cliVersion) || {}
    resourceVersion = prerelease.length ? version : String(major)
  }

  replaceAll(target(filename), '__docsifyVersion__', `${resourceVersion}`)

  // Return early if not opted for plugins
  if (!plugins) {
    return replace(target(filename), '\n  _plugins_', '')
  }

  const officialPlugins = [
    'disqus',
    'emoji',
    'external-script',
    'front-matter',
    'ga',
    'gitalk',
    'gtag',
    'matomo',
    'search',
    'zoom-image'
  ]

  const choices = officialPlugins.map(name => ({name, value: name}))
  const prompt = new MultiSelect({
    name: 'plugins',
    message: 'Select plugins to be used',
    hint: '(Use <space> to select, <return> to submit)',
    default: '',
    choices,
    indicator(state, choice) {
      if (choice.enabled) {
        return chalk.cyan(state.symbols.radio.on)
      }

      return chalk.gray(state.symbols.radio.off)
    }
  })

  prompt.on('cancel', () => replace(target(filename), '\n  _plugins_', ''))

  let answers = []
  try {
    answers = await prompt.run()
  } catch (err) {
    if (err) {
      logger.error(err)
      process.exitCode = 1
    }

    return
  }

  replace(target(filename), '  _plugins_', '_plugin'.repeat(answers.length + 1))

  answers.forEach(plugin => {
    const url = `//cdn.jsdelivr.net/npm/docsify@${resourceVersion}/dist/plugins/${plugin}.min.js`
    replace(target(filename), '_plugin', `  <script src="${url}"></script>\n`)
  })

  replace(target(filename), '\n_plugin', '')
}
