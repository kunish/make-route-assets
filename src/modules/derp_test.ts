import { assertEquals } from "jsr:@std/assert";
import {
  derpCidrs,
  type DerpMap,
  fetchDerpMap,
  toMihomoIpcidrRuleSet,
} from "./derp.ts";

const addressesIn = (derpMap: DerpMap) => {
  const v4 = new Set<string>();
  const v6 = new Set<string>();

  for (const region of Object.values(derpMap.Regions ?? {})) {
    for (const node of region?.Nodes ?? []) {
      const ipv4 = node.IPv4?.trim();
      const ipv6 = node.IPv6?.trim();
      if (ipv4 && ipv4.toLowerCase() !== "none") v4.add(`${ipv4}/32`);
      if (ipv6 && ipv6.toLowerCase() !== "none") v6.add(`${ipv6}/128`);
    }
  }

  return { v4, v6 };
};

Deno.test("rule-set keeps map order, drops none, and dedupes", () => {
  const derpMap: DerpMap = {
    Regions: {
      "14": {
        Nodes: [
          {
            HostName: "derp14e.tailscale.com",
            IPv4: "176.58.93.27",
            IPv6: "2a00:dd80:3c::343",
          },
          {
            HostName: "duplicate",
            IPv4: "176.58.93.27",
            IPv6: "2a00:dd80:3c::343",
          },
          { HostName: "disabled", IPv4: "none", IPv6: " none " },
          { HostName: "blank", IPv4: "  ", IPv6: "" },
        ],
      },
      "15": null,
      "16": { Nodes: null },
    },
  };

  assertEquals(derpCidrs(derpMap), {
    v4: ["176.58.93.27/32"],
    v6: ["2a00:dd80:3c::343/128"],
  });
});

Deno.test("mihomo ipcidr yaml has no trailing newline", () => {
  assertEquals(
    toMihomoIpcidrRuleSet(["176.58.93.27/32", "1.2.3.4/32"]),
    'payload:\n  - "176.58.93.27/32"\n  - "1.2.3.4/32"',
  );
});

Deno.test("live derpmap addresses are exactly the generated rule-set", async () => {
  const derpMap = await fetchDerpMap();
  const generated = derpCidrs(derpMap);
  const expected = addressesIn(derpMap);

  assertEquals(new Set(generated.v4), expected.v4);
  assertEquals(new Set(generated.v6), expected.v6);
  assertEquals(generated.v4.length, expected.v4.size);
  assertEquals(generated.v6.length, expected.v6.size);

  // The 2026-11-22 release was missing derp14e. Fail if a live map that
  // still publishes it is dropped on the way into the rule-set.
  const raw = JSON.stringify(derpMap);
  if (raw.includes("176.58.93.27")) {
    assertEquals(generated.v4.includes("176.58.93.27/32"), true);
  }
  if (raw.includes("2a00:dd80:3c::343")) {
    assertEquals(generated.v6.includes("2a00:dd80:3c::343/128"), true);
  }
});
