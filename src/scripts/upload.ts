import { S3Client } from "jsr:@bradenmacdonald/s3-lite-client";
import { basename } from "jsr:@std/path";
import { assets } from "~/constants.ts";

const s3client = new S3Client({
  endPoint: Deno.env.get("S3_ENDPOINT"),
  port: 443,
  bucket: "bkt1",
  region: "us-east-1",
  useSSL: true,
  accessKey: Deno.env.get("S3_ACCESS_KEY"),
  secretKey: Deno.env.get("S3_SECRET_KEY"),
});

const upload = async (filename: string, file: Uint8Array) =>
  await s3client.putObject(filename, file);

await Promise.all(
  assets.map(async ({ filepath, destination }) => {
    console.log("uploading", basename(filepath));

    await upload(destination, await Deno.readFile(filepath));
  })
);
