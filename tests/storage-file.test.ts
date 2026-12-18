import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { readAllowedStorageFile, StorageFileNotFound } from "../lib/storage/storage-file";

test("storage reads only regular files in allowed areas and refuses redirected folders", async () => {
  const base = await fs.mkdtemp(path.join(os.tmpdir(), "mxpage-storage-read-"));
  try {
    const root = path.join(base, "storage");
    const uploads = path.join(root, "uploads");
    const privateDir = path.join(root, "private");
    await fs.mkdir(uploads, { recursive: true });
    await fs.mkdir(privateDir);
    await fs.writeFile(path.join(uploads, "image.png"), "image");
    await fs.writeFile(path.join(privateDir, "internal.txt"), "private test fixture");
    await fs.symlink(privateDir, path.join(uploads, "redirected"), process.platform === "win32" ? "junction" : "dir");

    assert.equal((await readAllowedStorageFile(root, "uploads/image.png")).toString(), "image");
    assert.equal((await readAllowedStorageFile(root, path.join("uploads", "image.png"))).toString(), "image");
    for (const name of ["private/internal.txt", "uploads/../private/internal.txt", "uploads/redirected/internal.txt", "uploads/missing.png"]) {
      await assert.rejects(readAllowedStorageFile(root, name), StorageFileNotFound);
    }
  } finally {
    assert.equal(path.dirname(base), path.resolve(os.tmpdir()));
    assert.ok(path.basename(base).startsWith("mxpage-storage-read-"));
    await fs.rm(base, { recursive: true, force: true });
  }
});
