import { readdir, readFile } from "node:fs/promises"
import { dirname, extname, join, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

export const LIMIT = 1500
const codeExtensions = new Set([
  ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts",
  ".css", ".scss", ".sass", ".less", ".sql", ".html", ".sh",
  ".py", ".go", ".rs", ".java", ".kt", ".vue", ".svelte",
])
const generatedDirectories = new Set([
  ".git", "node_modules", "dist", "build", "coverage", ".cache",
  ".vercel", ".vite", ".fintest-local-data", "test-results", "playwright-report",
])

export function physicalLines(source) {
  if (source.length === 0) return 0
  const lines = source.split(/\r\n|\r|\n/)
  return lines.at(-1) === "" ? lines.length - 1 : lines.length
}

export async function checkCodeSize(root) {
  const files = []
  async function walk(directory) {
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory() && !generatedDirectories.has(entry.name)) {
        await walk(path)
      } else if (entry.isFile() && codeExtensions.has(extname(entry.name).toLowerCase())) {
        files.push({ path: relative(root, path), lines: physicalLines(await readFile(path, "utf8")) })
      }
    }
  }
  await walk(root)
  files.sort((a, b) => b.lines - a.lines || a.path.localeCompare(b.path))
  return { files, violations: files.filter((file) => file.lines > LIMIT) }
}

const scriptPath = fileURLToPath(import.meta.url)
if (process.argv[1] && resolve(process.argv[1]) === scriptPath) {
  const root = resolve(dirname(scriptPath), "..")
  const { files, violations } = await checkCodeSize(root)
  if (violations.length) {
    for (const file of violations) console.error(file.path + ": " + file.lines + " > " + LIMIT)
    process.exitCode = 1
  } else {
    const largest = files[0]
    console.log("Code size: " + files.length + " source files, limit " + LIMIT + ". Largest: " + (largest ? largest.path + " (" + largest.lines + " lines)" : "none"))
  }
}
