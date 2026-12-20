import fs from "fs/promises";
import path from "path";
import { createHash } from "crypto";

import type { AssetType, ProductAsset, Prisma } from "@prisma/client";
import { nanoid } from "nanoid";

import { prisma } from "@/lib/db/prisma";
import { env } from "@/lib/utils/env";
import { extFromMime, relativeStorageUrl, sanitizeFileName } from "@/lib/utils/files";
import { downloadGeneratedImage } from "./image-download";
import { readAllowedStorageFile } from "./storage-file";

function rootDir() {
  return path.resolve(process.cwd(), env.STORAGE_ROOT);
}

async function ensureDir(dirPath: string) {
  await fs.mkdir(dirPath, { recursive: true });
}

export async function ensureStorageScaffold() {
  await Promise.all([
    ensureDir(path.join(rootDir(), "uploads")),
    ensureDir(path.join(rootDir(), "generated")),
    ensureDir(path.join(rootDir(), "exports")),
  ]);
}

export async function saveUploadAsset(params: {
  projectId: string;
  type: AssetType;
  fileName: string;
  mimeType?: string | null;
  fileBuffer: Buffer;
  sortOrder: number;
  isMain?: boolean;
  purpose?: "product_identity" | "style_reference";
  uploadKey?: string;
  maxExistingBytes?: number;
  maxTotalBytes?: number;
}) {
  const id = params.uploadKey ? `upload-${createHash("sha256").update(`${params.projectId}:${params.uploadKey}`).digest("hex")}` : undefined;
  const uploadFingerprint = id ? createHash("sha256").update(JSON.stringify([params.fileName, params.mimeType, params.type, params.purpose])).update(params.fileBuffer).digest("hex") : undefined;
  if (id) {
    const existing = await prisma.productAsset.findUnique({ where: { id } });
    if (existing) {
      if ((existing.metadata as { uploadFingerprint?: string })?.uploadFingerprint !== uploadFingerprint) throw new Error("同一上传标识不能用于不同图片。");
      return existing;
    }
  }
  if (params.maxTotalBytes && (params.maxExistingBytes || 0) + params.fileBuffer.length > params.maxTotalBytes) throw new Error("每套原图总量不能超过 300MB，请分批上传。");
  await ensureStorageScaffold();
  const safeName = `${id || `${Date.now()}-${nanoid(6)}`}-${sanitizeFileName(params.fileName)}`;
  const dir = path.join(rootDir(), "uploads", params.projectId);
  await ensureDir(dir);
  const relativePath = path.join("uploads", params.projectId, safeName);
  await fs.writeFile(path.join(rootDir(), relativePath), params.fileBuffer);

  return prisma.productAsset.create({
    data: {
      ...(id ? { id } : {}),
      projectId: params.projectId,
      type: params.type,
      filePath: relativePath,
      fileName: params.fileName,
      mimeType: params.mimeType,
      sortOrder: params.sortOrder,
      isMain: params.isMain ?? false,
      metadata: {
        bytes: params.fileBuffer.byteLength,
        ...(uploadFingerprint ? { uploadFingerprint } : {}),
        ...(params.purpose ? { purpose: params.purpose } : {}),
      },
    },
  });
}

export async function saveGeneratedImage(params: {
  projectId: string;
  sectionId: string | null;
  xiaohongshuWorkId?: string;
  prompt: string;
  source: {
    url?: string | null;
    b64Json?: string | null;
    svgText?: string | null;
    mimeType?: string | null;
  };
  metadata?: Record<string, unknown>;
  persistAsset?: (data: Prisma.ProductAssetUncheckedCreateInput) => Promise<ProductAsset>;
}) {
  const { xiaohongshuWorkId } = params;
  if (xiaohongshuWorkId !== undefined && !/^[a-z0-9-]{1,64}$/i.test(xiaohongshuWorkId)) {
    throw new Error("无效的小红书作品编号。");
  }

  const mimeType =
    params.source.svgText ? "image/svg+xml" : params.source.mimeType ?? "image/png";
  const ext = extFromMime(mimeType);
  const fileName = `${Date.now()}-${nanoid(6)}.${ext}`;
  const workFolder = xiaohongshuWorkId ? `xhs-${xiaohongshuWorkId}` : params.projectId;
  const relativePath = path.join("generated", workFolder, fileName);
  const absolutePath = path.join(rootDir(), relativePath);
  await ensureStorageScaffold();
  await ensureDir(path.dirname(absolutePath));

  if (params.source.svgText) {
    await fs.writeFile(absolutePath, params.source.svgText, "utf8");
  } else if (params.source.b64Json) {
    await fs.writeFile(absolutePath, Buffer.from(params.source.b64Json, "base64"));
  } else if (params.source.url) {
    const bytes = await downloadGeneratedImage(params.source.url);
    await fs.writeFile(absolutePath, bytes);
  } else {
    throw new Error("Image generation produced no usable image output.");
  }

  const data: Prisma.ProductAssetUncheckedCreateInput = {
      projectId: params.projectId,
      sectionId: params.sectionId,
      type: "GENERATED",
      filePath: relativePath,
      fileName,
      mimeType,
      sortOrder: 0,
      metadata: {
        prompt: params.prompt,
        ...(params.metadata ?? {}),
        ...(xiaohongshuWorkId ? { xiaohongshuWorkId } : {}),
      },
    };
  return params.persistAsset ? params.persistAsset(data) : prisma.productAsset.create({ data });
}

export async function deleteAssetRecord(assetId: string) {
  const asset = await prisma.productAsset.findUnique({ where: { id: assetId } });
  if (!asset) {
    return null;
  }

  const absolutePath = path.join(rootDir(), asset.filePath);
  await fs.rm(absolutePath, { force: true });
  await prisma.productAsset.delete({ where: { id: assetId } });
  return asset;
}

export function assetPublicUrl(asset: Pick<ProductAsset, "filePath"> | null | undefined) {
  if (!asset) {
    return null;
  }

  return relativeStorageUrl(asset.filePath);
}

export async function readStorageFile(relativePath: string) {
  return readAllowedStorageFile(rootDir(), relativePath);
}
