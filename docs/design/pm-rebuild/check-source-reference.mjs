import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import ts from 'typescript'
import { getNavGroupsData } from '../../../src/config/navigationCore.ts'

const root = resolve(import.meta.dirname, '../../..')
const roles = [
  { label: 'PM', base: '/pm', role: 'PROJECT_MANAGER' },
  { label: 'SUP', base: '/sup', role: 'SUPERVISOR' },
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

function checkRole({ label, base, role }, app, pmFilter) {
  const routes = roleRoutes(app, base)
  const groups = getNavGroupsData(role).map(group => ({
    id: group.id,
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

  const issues = []
  const seenGroupIds = new Set()
  const seenLabels = new Set()
  const seenPaths = new Set()

  for (const group of groups) {
    if (!group.label?.trim()) issues.push(label + ': nhóm thiếu tiêu đề (' + group.id + ')')
    if (seenGroupIds.has(group.id)) issues.push(label + ': trùng group.id ' + group.id)
    seenGroupIds.add(group.id)
    if (!group.direct && (!group.items || group.items.length === 0)) {
      issues.push(label + ': nhóm rỗng ' + group.label)
    }
  }

  for (const dest of destinations) {
    if (!dest.label?.trim()) issues.push(label + ': mục thiếu nhãn (' + dest.path + ')')
    if (seenLabels.has(dest.label)) issues.push(label + ': trùng nhãn ' + dest.label)
    seenLabels.add(dest.label)
    if (seenPaths.has(dest.path)) issues.push(label + ': trùng đường dẫn ' + dest.path)
    seenPaths.add(dest.path)
  }

  console.log(label + ' (' + base + '): ' + groups.length + ' cụm cấp đầu, ' + destinations.length + ' đích sidebar')
  console.log('  Route: ' + (badRoutes.length ? 'FAIL' : 'PASS') + ' | Structure: ' + (issues.length ? 'FAIL' : 'PASS'))
  for (const { label: itemLabel, path } of badRoutes) console.log('  - Thiếu route trong nhánh ' + base + ': ' + itemLabel + ' (' + path + ')')
  for (const issue of issues) console.log('  - ' + issue)
  return Boolean(badRoutes.length || issues.length)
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
      console.error(role.label + ': ' + error.message)
      return 1
    }
  })
  console.log('CURRENT_VERIFIED: kiểm tra route và cấu trúc sidebar theo navigationCore.ts + App.tsx.')
  process.exitCode = results.includes(1) ? 1 : Math.max(...results)
} catch (error) {
  console.error(error.message)
  process.exitCode = 1
}
