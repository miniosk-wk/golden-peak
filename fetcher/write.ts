// 输出 JSON：先写临时文件再改名，避免前端读到半截文件。
import { mkdir, rename, writeFile, readFile } from 'node:fs/promises'
import { dirname } from 'node:path'

export async function writeJsonAtomic(path: string, data: unknown) {
  await mkdir(dirname(path), { recursive: true })
  const tmp = `${path}.tmp-${process.pid}`
  await writeFile(tmp, JSON.stringify(data))
  await rename(tmp, path)
}

export async function readJson<T = any>(path: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T
  } catch {
    return null
  }
}
