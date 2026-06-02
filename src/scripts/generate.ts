import { download } from "https://deno.land/x/download@v2.0.2/mod.ts";
import * as ipaddr from "https://deno.land/x/ipaddr@2.0.0/mod.ts";
import { join } from "jsr:@std/path";
import { distFolder, geoipDistFolder } from "~/constants.ts";

/**
 * output format:
 * bin/v2dat
 * dist/address-list.(ipv4|ipv6).rsc
 * dist/bird-noproxy-routes.(ipv4|ipv6).conf
 * dist/tailscale-derp.(ipv4|ipv6).yaml
 * dist/geoip/geoip.dat
 * dist/geoip/cn.txt
 * dist/geoip/cn-(v4|v6).txt
 */

await Deno.mkdir(geoipDistFolder, { recursive: true });

const geoipDatDownloadedFile = await download(
  "https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/geoip.dat",
  {
    dir: geoipDistFolder,
    file: "geoip.dat",
  }
);

const v2datCommand = new Deno.Command(join("bin", "v2dat"), {
  args: [
    "unpack",
    "geoip",
    "-o",
    geoipDistFolder,
    geoipDatDownloadedFile.fullPath,
  ],
  stdout: "piped",
});

const v2datCommandOutput = await v2datCommand.output();
console.log(new TextDecoder().decode(v2datCommandOutput.stdout));

const cnList = (await Deno.readTextFile(join(geoipDistFolder, "cn.txt"))).split(
  "\n"
);

const cnv4List = [];
const cnv6List = [];

for (const address of cnList) {
  const addressType = ipaddr.fromString(address)?.addressType;

  if (addressType === 4) {
    cnv4List.push(address);
  }

  if (addressType === 6) {
    cnv6List.push(address);
  }
}

await Deno.writeTextFile(
  join(geoipDistFolder, "cn-v4.txt"),
  cnv4List.join("\n")
);

await Deno.writeTextFile(
  join(geoipDistFolder, "cn-v6.txt"),
  cnv6List.join("\n")
);

const listName = "noproxy";

const rfc6890v4 = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.88.99.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/3",
];

const cnv4Result = `
/ip firewall address-list
remove [find list=${listName}]

${[...rfc6890v4, ...cnv4List]
  .map((ip) => `add dynamic=yes list=${listName} address=${ip}`)
  .join("\n")}
  `.trim();

await Deno.writeTextFile(join(distFolder, "address-list.ipv4.rsc"), cnv4Result);

const rfc6890v6 = ["::1/128", "fc00::/7", "fe80::/10"];

const cnv6Result = `
/ipv6 firewall address-list
remove [find list=${listName}]

${[...rfc6890v6, ...cnv6List]
  .map((ip) => `add dynamic=yes list=${listName} address=${ip}`)
  .join("\n")}
  `.trim();

await Deno.writeTextFile(join(distFolder, "address-list.ipv6.rsc"), cnv6Result);

const toBirdRoutes = (prefixes: string[]) =>
  [...new Set(prefixes)]
    .map((prefix) => `    route ${prefix} blackhole;`)
    .join("\n");

await Deno.writeTextFile(
  join(distFolder, "bird-noproxy-routes.ipv4.conf"),
  toBirdRoutes([...rfc6890v4, ...cnv4List])
);

await Deno.writeTextFile(
  join(distFolder, "bird-noproxy-routes.ipv6.conf"),
  toBirdRoutes([...rfc6890v6, ...cnv6List])
);

interface DerpNode {
  HostName: string;
  IPv4?: string;
  IPv6?: string;
}

interface DerpRegion {
  Nodes: DerpNode[];
}

interface DerpMap {
  Regions: Record<string, DerpRegion>;
}

const derpMap: DerpMap = await (
  await fetch("https://login.tailscale.com/derpmap/default")
).json();

const derpNodes = Object.values(derpMap.Regions).flatMap(
  (region) => region.Nodes
);

const dedupe = (values: (string | undefined)[]) =>
  [...new Set(values)].filter((value): value is string => Boolean(value));

const derpv4 = dedupe(derpNodes.map((node) => node.IPv4));
const derpv6 = dedupe(derpNodes.map((node) => node.IPv6));

// mihomo rule-provider, behavior=ipcidr, format=yaml
// https://wiki.metacubex.one/config/rule-providers/content
const toMihomoIpcidrRuleSet = (cidrs: string[]) =>
  ["payload:", ...cidrs.map((cidr) => `  - "${cidr}"`)].join("\n");

await Deno.writeTextFile(
  join(distFolder, "tailscale-derp.ipv4.yaml"),
  toMihomoIpcidrRuleSet(derpv4.map((ip) => `${ip}/32`))
);

await Deno.writeTextFile(
  join(distFolder, "tailscale-derp.ipv6.yaml"),
  toMihomoIpcidrRuleSet(derpv6.map((ip) => `${ip}/128`))
);
