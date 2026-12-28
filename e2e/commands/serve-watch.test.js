const test = require('ava')
const {resolve} = require('path')
const {isInNodeModules} = require('../../lib/util')

test('ignores node_modules at any depth under the served directory', t => {
  const root = resolve('docs')
  t.true(isInNodeModules(root, resolve(root, 'node_modules')))
  t.true(isInNodeModules(root, resolve(root, 'guides/node_modules/pkg/index.js')))
  t.true(isInNodeModules(root, resolve(root, 'guides\\node_modules\\pkg\\index.js')))
  t.false(isInNodeModules(root, resolve(root, 'node_modules-backup/intro.md')))
  t.false(isInNodeModules(root, resolve(root, 'my_node_modules/index.html')))
  t.false(isInNodeModules(root, resolve(root, 'node_modules.md')))
})

test('keeps watching docs served from inside node_modules', t => {
  const root = resolve('node_modules/example/docs')
  t.false(isInNodeModules(root, root))
  t.false(isInNodeModules(root, resolve(root, 'README.md')))
  t.true(isInNodeModules(root, resolve(root, 'node_modules/pkg/style.css')))
})
