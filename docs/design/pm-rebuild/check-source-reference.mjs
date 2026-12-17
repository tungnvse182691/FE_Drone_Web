import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import { getNavGroupsData } from '../../../src/config/navigationCore.ts'

const root = resolve(import.meta.dirname, '../../..')
const referenceDir = 'G:/My Drive/ChatGPTRP/Web/Nhiem vu 29 - SUP theo PM'
const roles = [
  { file: 'PM.html', base: '/pm', role: 'PROJECT_MANAGER' },
  { file: 'SUP.html', base: '/sup', role: 'SUPERVISOR' },
]

function parseSource(file, source, kind = ts.ScriptKind.TSX) {
  const parsed = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind)
  if (parsed.parseDiagnostics.length) {
    throw new Error(file + ': ' + ts.flattenDiagnosticMessageText(parsed.parseDiagnostics[0].messageText, '\n'))
  }
  return parsed
}

function findNodes(node, predicate) {
  const matches = []
  function visit(child) {
    if (predicate(child)) matches.push(child)
    ts.forEachChild(child, visit)
  }
  visit(node)
  return matches
}

function readTuple(node) {
  if (ts.isStringLiteral(node)) return node.text
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(readTuple)
  throw new Error('Biểu thức ngoài định nghĩa menu tĩnh: ' + node.getText())
}

function referenceMenu(file, html) {
  const source = html.match(/^const groups\s*=\s*\[[\s\S]*?^\s*[^\r\n]*\]\s*;?[ \t]*\r?$\n(?=(?:groups\.splice|const (?:home|pages)))/m)?.[0]
  if (!source) throw new Error(file + ': thiếu định nghĩa groups của sidebar')
  const parsed = parseSource(file + ' groups', source, ts.ScriptKind.JS)
  const groups = readTuple(parsed.statements[0].declarationList.declarations[0].initializer)

  // SUP applies this reorder before rendering groups. Read its indices from the reference.
  const reorders = [...html.matchAll(/^groups\.(.*)$/gm)]
  for (const [, statement] of reorders) {
    const reorder = statement.match(/^splice\((\d+),\s*0,\s*groups\.splice\((\d+),\s*1\)\[0\]\)\s*;?\s*$/)
    if (!reorder) throw new Error(file + ': chưa hỗ trợ thao tác menu groups.' + statement)
    const [moved] = groups.splice(Number(reorder[2]), 1)
    if (!moved) throw new Error(file + ': vị trí nhóm được dời không tồn tại')
    groups.splice(Number(reorder[1]), 0, moved)
  }

  const home = html.match(/(?:\$\('#nav'\)\.innerHTML=navLink\(|^const home\s*=\s*)\[\s*'([^']+)'\s*,\s*'([^']+)'/m)
  if (!home) throw new Error(file + ': thiếu mục Tổng quan trong định nghĩa sidebar')
  return [
    { label: home[2], key: home[1], direct: true, items: [] },
    ...groups.map(([label, , items]) => ({
      label,
      direct: false,
      items: items.map(([key, itemLabel]) => ({ key, label: itemLabel })),
    })),
  ]
}

function readPmSidebarFilter(sidebar) {
  const [navGroups] = findNodes(sidebar, node =>
    ts.isVariableDeclaration(node) && node.name.getText() === 'navGroups')
  if (!navGroups) throw new Error('Sidebar.tsx: thiếu định nghĩa navGroups')
  const [groupCondition] = findNodes(navGroups, node =>
    ts.isBinaryExpression(node) && node.left.getText() === 'group.id' &&
    node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken && ts.isStringLiteral(node.right))
  const excludedPaths = findNodes(navGroups, node =>
    ts.isBinaryExpression(node) && node.left.getText() === 'item.path' &&
    node.operatorToken.kind === ts.SyntaxKind.ExclamationEqualsEqualsToken && ts.isStringLiteral(node.right))
    .map(node => node.right.text)
  if (!groupCondition || !excludedPaths.length || !navGroups.getText().includes('RoleCode.PROJECT_MANAGER')) {
    throw new Error('Sidebar.tsx: kiểm lại cách xác định mục PM được hiển thị')
  }
  return { groupId: groupCondition.right.text, excludedPaths }
}

function openingRoute(node) {
  if (ts.isJsxElement(node)) node = node.openingElement
  if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) && node.tagName.getText() === 'Route') {
    return node
  }
}

function routePath(node) {
  const path = openingRoute(node)?.attributes.properties.find(attribute =>
    ts.isJsxAttribute(attribute) && attribute.name.getText() === 'path')
  if (!path) return
  const value = path.initializer
  if (value && ts.isStringLiteral(value)) return value.text
  if (value && ts.isJsxExpression(value) && value.expression && ts.isStringLiteralLike(value.expression)) {
    return value.expression.text
  }
  throw new Error('App.tsx: path cần đọc thủ công: ' + path.getText())
}

function roleRoutes(app, base) {
  const [roleRoot] = findNodes(app, node => ts.isJsxElement(node) && routePath(node) === base)
  if (!roleRoot) throw new Error('App.tsx: thiếu nhánh ' + base)
  const paths = new Set([base])
  function visit(node, parentPath) {
    const path = routePath(node)
    const fullPath = path === undefined ? parentPath
      : path.startsWith('/') ? path
        : parentPath + '/' + path
    if (path !== undefined) paths.add(fullPath)
    if (ts.isJsxElement(node)) {
      for (const child of node.children) visit(child, fullPath)
    } else if (!openingRoute(node)) {
      ts.forEachChild(node, child => visit(child, fullPath))
    }
  }
  for (const child of roleRoot.children) visit(child, base)
  return paths
}

function compareMenu(expected, actual, location, differences, groupLevel = true) {
  const keyOf = entry => JSON.stringify([entry.label, entry.direct ?? false])
  const actualByKey = new Map(actual.map(entry => [keyOf(entry), entry]))
  const expectedByKey = new Map(expected.map(entry => [keyOf(entry), entry]))
  for (const entry of expected) {
    if (!actualByKey.has(keyOf(entry))) {
      differences.push(location + ': thiếu ' + entry.label + ' (HTML #' + (entry.key ?? 'nhóm') + ')')
    }
  }
  const seen = new Set()
  for (const entry of actual) {
    const key = keyOf(entry)
    if (seen.has(key)) differences.push(location + ': lặp ' + entry.label)
    seen.add(key)
    if (!expectedByKey.has(key)) differences.push(location + ': dư ' + entry.label + (entry.path ? ' (' + entry.path + ')' : ''))
  }
  const expectedOrder = [...expectedByKey.keys()].filter(key => actualByKey.has(key))
  const actualOrder = [...actualByKey.keys()].filter(key => expectedByKey.has(key))
  if (expectedOrder.some((key, index) => key !== actualOrder[index])) {
    differences.push(location + ': thứ tự HTML [' + expectedOrder.map(key => expectedByKey.get(key).label).join(' → ') +
      '], Web [' + actualOrder.map(key => actualByKey.get(key).label).join(' → ') + ']')
  }
  if (!groupLevel) return
  for (const entry of expected) {
    const match = actualByKey.get(keyOf(entry))
    if (match && !entry.direct) compareMenu(entry.items, match.items, location + ' / ' + entry.label, differences, false)
  }
}

function checkRole({ file, base, role }, app, pmFilter) {
  const expected = referenceMenu(file, readFileSync(resolve(referenceDir, file), 'utf8'))
  const routes = roleRoutes(app, base)
  const groups = getNavGroupsData(role).map(group => ({
    label: group.title,
    direct: Boolean(group.directPath),
    path: group.directPath,
    items: (group.items ?? []).filter(item =>
      base !== '/pm' || group.id !== pmFilter.groupId || !pmFilter.excludedPaths.includes(item.path)),
  }))
  const destinations = groups.flatMap(group => group.direct ? [group, ...group.items] : group.items)
  const badRoutes = destinations.filter(({ path }) => {
    const pathname = path.split(/[?#]/, 1)[0]
    return !pathname.startsWith(base + '/') || !routes.has(pathname)
  })
  const differences = []
  compareMenu(expected, groups, file, differences)
  console.log(file + ' (' + base + '): ' + groups.length + ' mục cấp đầu, ' + destinations.length + ' đích sidebar')
  console.log('  Route: ' + (badRoutes.length ? 'FAIL' : 'PASS') + ' | Menu: ' + (differences.length ? 'FAIL' : 'PASS'))
  for (const { label, path } of badRoutes) console.log('  - Thiếu route trong nhánh ' + base + ': ' + label + ' (' + path + ')')
  for (const difference of differences) console.log('  - ' + difference)
  return Boolean(badRoutes.length || differences.length)
}

try {
  const app = parseSource('src/App.tsx', readFileSync(resolve(root, 'src/App.tsx'), 'utf8'))
  const results = roles.map(role => {
    try {
      const file = 'src/components/layout/Sidebar.tsx'
      const pmFilter = role.base === '/pm'
        ? readPmSidebarFilter(parseSource(file, readFileSync(resolve(root, file), 'utf8')))
        : undefined
      return checkRole(role, app, pmFilter) ? 2 : 0
    } catch (error) {
      console.error(role.file + ': ' + error.message)
      return 1
    }
  })
  console.log('CURRENT_VERIFIED: các kết quả cấu trúc đã đọc. API live, hiển thị và thao tác: UNKNOWN.')
  process.exitCode = results.includes(1) ? 1 : Math.max(...results)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
