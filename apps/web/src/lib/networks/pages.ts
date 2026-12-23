import {
  ACTIVE_FAMILIES,
  CHAIN_FAMILIES,
  getChainsByFamily,
  getChunkDataBudget,
  isChainActive,
  storageChunkCount,
  type ChainConfig,
  type ChainFamily,
} from "@fileonchain/sdk";
import { FAMILY_TRANSPORTS } from "@/lib/networks/families";

/**
 * `/integrations/<family>`: one page per chain family, derived from the
 * chain registry. A family is indexable (and listed in the sitemap and
 * `llms.txt`) only while at least one of its networks is open for uploads.
 * The rest still render, linked from `/integrations` and marked `noindex`,
 * so flipping a chain to `"active"` in the registry promotes its page.
 */
export const isFamily = (value: string): value is ChainFamily =>
  (CHAIN_FAMILIES as readonly string[]).includes(value);

export const isFamilyIndexable = (family: ChainFamily): boolean => ACTIVE_FAMILIES.includes(family);

export const familyPath = (family: ChainFamily): string => `/integrations/${family}`;

const listNames = (chains: readonly ChainConfig[]): string =>
  new Intl.ListFormat("en", { type: "conjunction" }).format(chains.map((chain) => chain.name));

export const familyTitle = (family: ChainFamily): string =>
  family === "substrate"
    ? "Store and Anchor Files on Autonomys"
    : `Anchor File Hashes on ${FAMILY_TRANSPORTS[family].name}`;

export const familyDescription = (family: ChainFamily): string => {
  const { name } = FAMILY_TRANSPORTS[family];
  return isFamilyIndexable(family)
    ? `Record a file's hash on ${name}: which networks are open, how an anchor is written, size limits per transaction, and the SDK client to use.`
    : `The FileOnChain adapter for ${name}: how an anchor would be written, size limits per transaction, and its current integration status.`;
};

/** The direct answer at the top of the page, true to the registry's flags. */
export const familyAnswer = (family: ChainFamily): string => {
  const { name } = FAMILY_TRANSPORTS[family];
  const open = getChainsByFamily(family).filter(isChainActive);
  const mainnets = open.filter((chain) => !chain.testnet);
  const testnets = open.filter((chain) => chain.testnet);
  if (open.length === 0) {
    return `No ${name} network is open for uploads on FileOnChain yet. The SDK client exists and builds, and this page shows how it works and where each network stands.`;
  }
  if (mainnets.length === 0) {
    return `You can anchor files on ${listNames(testnets)} today. These are test networks, so use them to try the flow and not for evidence you need to keep. No ${name} mainnet is open yet.`;
  }
  return `You can anchor files on ${listNames(mainnets)} today${testnets.length ? `, and try the flow on ${listNames(testnets)} first` : ""}. You need a wallet with enough balance for the network fee, or account credits.`;
};

export const SAMPLE_SIZES = [
  { label: "100 KB", bytes: 100 * 1024 },
  { label: "1 MB", bytes: 1024 * 1024 },
  { label: "10 MB", bytes: 10 * 1024 * 1024 },
  { label: "100 MB", bytes: 100 * 1024 * 1024 },
] as const;

export interface StorageRow {
  family: ChainFamily;
  name: string;
  /** Raw file bytes per chunk, or `null` when no useful slice fits. */
  chunkBytes: number | null;
  open: boolean;
}

/** Per-family storage capacity, largest chunk first. */
export const storageRows = (): StorageRow[] =>
  CHAIN_FAMILIES.map((family) => ({
    family,
    name: FAMILY_TRANSPORTS[family].name,
    chunkBytes: getChunkDataBudget(getChainsByFamily(family)[0]),
    open: isFamilyIndexable(family),
  })).sort(
    (a, b) => (b.chunkBytes ?? 0) - (a.chunkBytes ?? 0) || Number(b.open) - Number(a.open) || a.name.localeCompare(b.name),
  );

export const chunksFor = (family: ChainFamily, bytes: number): number | null =>
  storageChunkCount(getChainsByFamily(family)[0], bytes);
