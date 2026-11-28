import { join } from "jsr:@std/path";

/**
 * Official Tailscale DERP map. Fetched at build time so rule-sets are not
 * a checked-in snapshot of node addresses.
 * https://tailscale.com/kb/1082/firewall-ports
 */
export const DERP_MAP_URL = "https://login.tailscale.com/derpmap/default";

export interface DerpNode {
  HostName?: string;
  IPv4?: string;
  IPv6?: string;
}

export interface DerpRegion {
  Nodes?: DerpNode[] | null;
}

export interface DerpMap {
  Regions?: Record<string, DerpRegion | null> | null;
}

export interface DerpCidrs {
  v4: string[];
  v6: string[];
}

/**
 * Tailscale uses the literal "none" to disable an address family. An empty
 * IPv4/IPv6 means "resolve HostName", which this rule-set does not do: mihomo
 * needs concrete CIDRs, and the default map publishes an address per node.
 */
const usableAddress = (value: string | undefined): string | undefined => {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.toLowerCase() === "none") return undefined;
  return trimmed;
};

const dedupe = (values: (string | undefined)[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    if (!value || seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }

  return result;
};

/** CIDRs for every DERP node address currently in the map, in map order. */
export const derpCidrs = (derpMap: DerpMap): DerpCidrs => {
  const nodes = Object.values(derpMap.Regions ?? {}).flatMap(
    (region) => region?.Nodes ?? [],
  );

  return {
    v4: dedupe(nodes.map((node) => usableAddress(node.IPv4))).map(
      (ip) => `${ip}/32`,
    ),
    v6: dedupe(nodes.map((node) => usableAddress(node.IPv6))).map(
      (ip) => `${ip}/128`,
    ),
  };
};

// mihomo rule-provider, behavior=ipcidr, format=yaml
// https://wiki.metacubex.one/config/rule-providers/content
// No trailing newline: that is the format already published in releases.
export const toMihomoIpcidrRuleSet = (cidrs: string[]): string =>
  ["payload:", ...cidrs.map((cidr) => `  - "${cidr}"`)].join("\n");

export const fetchDerpMap = async (
  url: string = DERP_MAP_URL,
): Promise<DerpMap> => {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `failed to fetch DERP map ${url}: ${response.status} ${response.statusText}`,
    );
  }

  const derpMap = (await response.json()) as DerpMap;

  if (!derpMap.Regions || Object.keys(derpMap.Regions).length === 0) {
    throw new Error(`DERP map ${url} has no regions`);
  }

  return derpMap;
};

export const writeDerpRuleSets = async (
  dist: string,
  derpMap?: DerpMap,
): Promise<DerpCidrs> => {
  const map = derpMap ?? (await fetchDerpMap());
  const cidrs = derpCidrs(map);

  if (cidrs.v4.length === 0 || cidrs.v6.length === 0) {
    throw new Error(
      `refusing to write an empty DERP rule-set (v4=${cidrs.v4.length}, v6=${cidrs.v6.length})`,
    );
  }

  await Deno.mkdir(dist, { recursive: true });
  await Deno.writeTextFile(
    join(dist, "tailscale-derp.ipv4.yaml"),
    toMihomoIpcidrRuleSet(cidrs.v4),
  );
  await Deno.writeTextFile(
    join(dist, "tailscale-derp.ipv6.yaml"),
    toMihomoIpcidrRuleSet(cidrs.v6),
  );

  return cidrs;
};
