import { distFolder } from "~/constants.ts";
import { writeDerpRuleSets } from "~/modules/derp.ts";

const { v4, v6 } = await writeDerpRuleSets(distFolder);

console.log(`tailscale-derp.ipv4.yaml ${v4.length} entries`);
console.log(`tailscale-derp.ipv6.yaml ${v6.length} entries`);
