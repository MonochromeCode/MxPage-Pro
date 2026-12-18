import fs from "node:fs/promises";
import path from "node:path";

export class StorageFileNotFound extends Error {
  constructor() { super("找不到素材文件。"); }
}

export async function readAllowedStorageFile(root: string, relativePath: string) {
  const [area, ...parts] = relativePath.split(/[\\/]/);
  if (!["uploads", "generated", "exports"].includes(area) || !parts.length
    || parts.some(part => !part || part === "." || part === ".." || /[:\x00-\x1f]/.test(part) || /[. ]$/.test(part))) {
    throw new StorageFileNotFound();
  }
  try {
    const realRoot = await fs.realpath(root);
    const areaRoot = path.join(realRoot, area);
    const target = await fs.realpath(path.join(areaRoot, ...parts));
    const relative = path.relative(areaRoot, target);
    if (!relative || relative === ".." || relative.startsWith(".." + path.sep)
      || path.isAbsolute(relative) || !(await fs.stat(target)).isFile()) throw new StorageFileNotFound();
    return await fs.readFile(target);
  } catch (error) {
    if (["ENOENT", "ENOTDIR", "ELOOP"].includes((error as NodeJS.ErrnoException).code ?? "")) throw new StorageFileNotFound();
    throw error;
  }
}
