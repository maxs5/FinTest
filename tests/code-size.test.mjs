import test from "node:test"
import assert from "node:assert/strict"
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { checkCodeSize, physicalLines, LIMIT } from "../scripts/check-code-size.mjs"

test("physical line count handles trailing newline and Windows line endings", () => {
  assert.equal(physicalLines(""), 0)
  assert.equal(physicalLines("code"), 1)
  assert.equal(physicalLines("code\n"), 1)
  assert.equal(physicalLines("a\r\nb\r\n"), 2)
})

test("limit accepts 1500 and rejects 1501 across source and migration types", async () => {
  const root = await mkdtemp(join(tmpdir(), "fintest-size-"))
  try {
    await mkdir(join(root, "src"))
    await mkdir(join(root, "database"))
    await mkdir(join(root, "dist"))
    await writeFile(join(root, "src", "at-limit.ts"), "x\n".repeat(LIMIT))
    await writeFile(join(root, "database", "over.sql"), "x\n".repeat(LIMIT + 1))
    await writeFile(join(root, "dist", "generated.js"), "x\n".repeat(LIMIT + 10))
    await writeFile(join(root, "pnpm-lock.yaml"), "x\n".repeat(LIMIT + 10))
    const { files, violations } = await checkCodeSize(root)
    assert.equal(files.length, 2)
    assert.deepEqual(violations, [{ path: join("database", "over.sql"), lines: LIMIT + 1 }])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
