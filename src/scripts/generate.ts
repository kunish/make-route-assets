import { download } from "https://deno.land/x/download@v2.0.2/mod.ts";
import * as ipaddr from "https://deno.land/x/ipaddr@2.0.0/mod.ts";
import { join } from "jsr:@std/path";
import { distFolder, geoipDistFolder } from "~/constants.ts";
import { writeDerpRuleSets } from "~/modules/derp.ts";

/**
 * output format:
 * dist/address-list.(ipv4|ipv6).rsc
 * dist/bird-noproxy-routes.(ipv4|ipv6).conf
 * dist/tailscale-derp.(ipv4|ipv6).yaml
 * dist/geoip/cn.txt
 * dist/geoip/cn-(v4|v6).txt
 */

await Deno.mkdir(geoipDistFolder, { recursive: true });

// Loyalsoldier/geoip publishes every geoip.dat category as plain text in the
// same release, so read cn.txt directly instead of unpacking geoip.dat with a
// separately built v2dat binary (the kunish/v2dat fork it came from is gone).
await download(
  "https://cdn.jsdelivr.net/gh/Loyalsoldier/geoip@release/text/cn.txt",
  {
    dir: geoipDistFolder,
    file: "cn.txt",
  }
);

const cnList = (await Deno.readTextFile(join(geoipDistFolder, "cn.txt")))
  .split("\n")
  .map((line) => line.trim())
  .filter(Boolean);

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

// Never publish a release with an empty CN list: rule-providers would route
// all mainland traffic through the proxy.
if (cnv4List.length === 0 || cnv6List.length === 0) {
  throw new Error(
    `cn.txt looks wrong: ${cnv4List.length} IPv4 and ${cnv6List.length} IPv6 prefixes`,
  );
}
console.log(`cn.txt: ${cnv4List.length} IPv4, ${cnv6List.length} IPv6 prefixes`);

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

// Rewritten from the live DERP map on every build. Nothing in git is a
// snapshot of these addresses; a release is stale only until the next run.
const { v4: derpv4, v6: derpv6 } = await writeDerpRuleSets(distFolder);
console.log(
  `tailscale-derp.ipv4.yaml ${derpv4.length} entries, tailscale-derp.ipv6.yaml ${derpv6.length} entries`,
);
