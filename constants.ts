import { join } from "jsr:@std/path";

export const distFolder = join("dist");
export const geoipDistFolder = join(distFolder, "geoip");

export const assets = [
  {
    filepath: join(distFolder, "address-list.ipv4.rsc"),
    destination: "file/address-list.ipv4.rsc",
  },
  {
    filepath: join(distFolder, "address-list.ipv6.rsc"),
    destination: "file/address-list.ipv6.rsc",
  },
];
