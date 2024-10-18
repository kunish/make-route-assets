import { S3Client } from "jsr:@bradenmacdonald/s3-lite-client";
import { join } from "jsr:@std/path/join";
import { distFolder } from "~/constants.ts";

const s3client = new S3Client({
  endPoint: "https://minio.kunish.org",
  port: 443,
  bucket: "bkt1",
  region: "us-east-1",
  useSSL: true,
  accessKey: Deno.env.get("MINIO_ACCESS_KEY"),
  secretKey: Deno.env.get("MINIO_SECRET_KEY"),
});

const upload = async (filename: string, file: Uint8Array) =>
  await s3client.putObject(filename, file);

const uploads = [
  {
    filepath: join(distFolder, "address-list.ipv4.rsc"),
    destination: "geoip/address-list.ipv4.rsc",
  },
  {
    filepath: join(distFolder, "address-list.ipv6.rsc"),
    destination: "geoip/address-list.ipv6.rsc",
  },
];

await Promise.all(
  uploads.map(
    async ({ filepath, destination }) =>
      await upload(filepath, await Deno.readFile(destination))
  )
);
