import crypto from "crypto";

import { env } from "@/lib/utils/env";

const algorithm = "aes-256-gcm";
const ivLength = 12;

function getKey() {
  return crypto.createHash("sha256").update(env.APP_SECRET).digest();
}

export function encryptSecret(value: string) {
  const iv = crypto.randomBytes(ivLength);
  const cipher = crypto.createCipheriv(algorithm, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("hex"), tag.toString("hex"), encrypted.toString("hex")].join(":");
}
