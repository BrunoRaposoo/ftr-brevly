import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

export interface R2Env {
  CLOUDFLARE_ACCOUNT_ID?: string;
  CLOUDFLARE_ACCESS_KEY_ID?: string;
  CLOUDFLARE_SECRET_ACCESS_KEY?: string;
  CLOUDFLARE_BUCKET?: string;
}

export interface R2 {
  upload(key: string, body: string): Promise<void>;
}

export function createR2(env: R2Env): R2 | null {
  const { CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_ACCESS_KEY_ID, CLOUDFLARE_SECRET_ACCESS_KEY, CLOUDFLARE_BUCKET } =
    env;
  if (
    !CLOUDFLARE_ACCOUNT_ID ||
    !CLOUDFLARE_ACCESS_KEY_ID ||
    !CLOUDFLARE_SECRET_ACCESS_KEY ||
    !CLOUDFLARE_BUCKET
  ) {
    return null;
  }
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: CLOUDFLARE_ACCESS_KEY_ID,
      secretAccessKey: CLOUDFLARE_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
  });
  return {
    async upload(key, body) {
      await client.send(
        new PutObjectCommand({
          Bucket: CLOUDFLARE_BUCKET,
          Key: key,
          Body: body,
          ContentType: "text/csv",
          ContentDisposition: 'attachment; filename="links.csv"',
        })
      );
    },
  };
}
