import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const failures = []
const ignoredDirectories = new Set(['.git', 'node_modules', 'dist', 'coverage'])
const sourceExtensions = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json', '.html'])
const forbiddenPathParts = new Set([
  'backend',
  'server',
  'database',
  'migrations',
  'infra',
  'domain',
  'services',
])
const forbiddenPackages = [
  /^@supabase\//,
  /^@prisma\/client$/,
  /^drizzle-orm(?:\/|$)/,
  /^pg$/,
  /^postgres$/,
  /^prisma$/,
  /^next(?:\/|$)/,
  /^express$/,
  /^fastify$/,
]
const secretEnvironmentName = /(?:SECRET|TOKEN|API_KEY|PRIVATE_KEY|DATABASE_URL|DB_URL|PASSWORD|CREDENTIAL)/i
const importPattern = /(?:from\s*|import\s*\(\s*|require\s*\(\s*)["']([^"']+)["']/g
const envReferencePattern = /(?:import\.meta\.env|process\.env)\.([A-Z][A-Z0-9_]*)/g
const dotenvAssignmentPattern = /^\s*([A-Z][A-Z0-9_]*)\s*=/gm

function walk(directory, files = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    const absolutePath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      walk(absolutePath, files)
    } else if (entry.isFile()) {
      files.push(absolutePath)
    }
  }
  return files
}

function fail(file, message) {
  failures.push(`${path.relative(root, file)}: ${message}`)
}

const files = walk(root)
for (const file of files) {
  const relativePath = path.relative(root, file).replaceAll('\\', '/')
  const pathParts = relativePath.toLowerCase().split('/')
  const basename = path.basename(file).toLowerCase()

  if (pathParts.some((part) => forbiddenPathParts.has(part))) {
    fail(file, 'server/backend/database/operations paths are not allowed in FE')
  }
  if (basename === 'route.ts' || basename === 'route.tsx' || basename === 'middleware.ts' ||
      basename.endsWith('.server.ts') || basename.endsWith('.server.tsx')) {
    fail(file, 'server entrypoints and server-only modules are not allowed in FE')
  }
  if (basename.startsWith('.env') && basename !== '.env.example') {
    fail(file, 'local or deployment environment files must not be committed')
  }

  const extension = path.extname(file).toLowerCase()
  if (basename.startsWith('.env')) {
    const contents = fs.readFileSync(file, 'utf8')
    for (const match of contents.matchAll(dotenvAssignmentPattern)) {
      if (/SUPABASE/i.test(match[1])) {
        fail(file, `Supabase environment configuration is forbidden in FE: ${match[1]}`)
      }
      if (secretEnvironmentName.test(match[1])) {
        fail(file, `secret-like environment variable is forbidden: ${match[1]}`)
      }
    }
  }
  if (!sourceExtensions.has(extension) || relativePath === 'scripts/check-boundaries.mjs') continue
  const content = fs.readFileSync(file, 'utf8')

  for (const match of content.matchAll(importPattern)) {
    const specifier = match[1]
    if (specifier.startsWith('node:') || ['fs', 'path', 'crypto', 'http', 'https', 'net', 'tls'].includes(specifier)) {
      fail(file, `Node/server module import is not allowed: ${specifier}`)
    }
    if (forbiddenPackages.some((pattern) => pattern.test(specifier))) {
      fail(file, `backend package import is not allowed: ${specifier}`)
    }
  }

  for (const match of content.matchAll(envReferencePattern)) {
    const name = match[1]
    if (/SUPABASE/i.test(name)) {
      fail(file, `Supabase configuration is forbidden in FE: ${name}`)
    }
    if (secretEnvironmentName.test(name)) {
      fail(file, `secret-like Vite environment variable is forbidden: ${name}`)
    }
    if (name.startsWith('NEXT_PUBLIC_')) {
      fail(file, `Next.js environment variable is not part of the Vite client contract: ${name}`)
    }
  }

  if (/https?:\/\/[a-z0-9.-]+\.supabase\.co\b/i.test(content)) {
    fail(file, 'Direct Supabase URLs are forbidden in FE')
  }
}

const packageFile = path.join(root, 'package.json')
const packageJson = JSON.parse(fs.readFileSync(packageFile, 'utf8'))
for (const dependency of Object.keys({
  ...packageJson.dependencies,
  ...packageJson.devDependencies,
})) {
  if (forbiddenPackages.some((pattern) => pattern.test(dependency))) {
    fail(packageFile, `backend dependency is not allowed: ${dependency}`)
  }
}

const requiredInstructions = [
  'fe is ui and api calls only',
  'do not add server code',
  'database access',
  'secrets',
  'business logic',
  'api changes are requested from the be team',
]
for (const instructionFile of [
  'CLAUDE.md',
  'AGENTS.md',
  '.github/copilot-instructions.md',
]) {
  const fullPath = path.join(root, instructionFile)
  if (!fs.existsSync(fullPath)) {
    fail(fullPath, 'required instruction file is missing')
    continue
  }
  const contents = fs.readFileSync(fullPath, 'utf8').toLowerCase()
  for (const required of requiredInstructions) {
    if (!contents.includes(required)) {
      fail(fullPath, `required instruction is missing: "${required}"`)
    }
  }
}

const distDirectory = path.join(root, 'dist')
const sourceMaps = fs.existsSync(distDirectory)
  ? walk(distDirectory).filter((file) => file.endsWith('.map'))
  : []
if (sourceMaps.length > 0) {
  for (const sourceMap of sourceMaps) fail(sourceMap, 'production source maps are forbidden')
}

if (failures.length > 0) {
  console.error('FE boundary checks failed:')
  for (const failure of failures) console.error(`- ${failure}`)
  process.exitCode = 1
} else {
  console.log('FE boundary checks passed.')
}
