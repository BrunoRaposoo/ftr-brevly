import { afterEach, describe, expect, it, vi } from "vitest";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createR2, type R2Env } from "./r2.js";

function fullEnv(): R2Env {
  return {
    CLOUDFLARE_ACCOUNT_ID: "account",
    CLOUDFLARE_ACCESS_KEY_ID: "key",
    CLOUDFLARE_SECRET_ACCESS_KEY: "secret",
    CLOUDFLARE_BUCKET: "brevly",
  };
}

describe("createR2", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null when any required env var is missing", () => {
    expect(createR2({})).toBeNull();
    expect(
      createR2({
        CLOUDFLARE_ACCOUNT_ID: "account",
        CLOUDFLARE_ACCESS_KEY_ID: "key",
        CLOUDFLARE_SECRET_ACCESS_KEY: "secret",
      })
    ).toBeNull();
  });

  it("returns an r2 object with an upload method when env is complete", () => {
    const r2 = createR2(fullEnv());
    expect(r2).not.toBeNull();
    expect(typeof r2!.upload).toBe("function");
  });

  it("uploads with bucket, key, content-type and attachment disposition", async () => {
    const sendMock = vi.spyOn(S3Client.prototype, "send").mockResolvedValue(undefined);
    const r2 = createR2(fullEnv())!;

    await r2.upload("file.csv", "originalUrl,shortUrl");

    expect(sendMock).toHaveBeenCalledTimes(1);
    const command = sendMock.mock.calls[0][0] as PutObjectCommand;
    expect(command.input).toMatchObject({
      Bucket: "brevly",
      Key: "file.csv",
      Body: "originalUrl,shortUrl",
      ContentType: "text/csv",
      ContentDisposition: 'attachment; filename="links.csv"',
    });
  });
});
