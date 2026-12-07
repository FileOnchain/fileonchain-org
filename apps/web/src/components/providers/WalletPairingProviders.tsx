"use client";

import type { ReactNode } from "react";
import { TonConnectProvider } from "@/components/auth/TonConnectProvider";
import { HederaAppKitProvider } from "@/components/auth/HederaAppKitProvider";

/**
 * Client wrapper for the two wallet-pairing providers. Mounted only around
 * the surfaces that pair TON or Hedera wallets: `WalletConnectPanel` (itself
 * lazy-loaded by the connect modal and the login page) and the profile
 * page's wallet linking. It used to wrap the whole app from the root layout,
 * which put ~200 KB gzipped of TON Connect UI on every page. Both providers
 * keep a module-level singleton, so mounting them in several subtrees
 * shares one TON Connect instance and one AppKit init.
 *
 * Do not move this back to the root layout, and never wrap the app's
 * `children` in `next/dynamic({ ssr: false })`: that mounts a
 * client-side-rendering bailout, and every page prerendered as an empty
 * `<template data-dgst="BAILOUT_TO_CLIENT_SIDE_RENDERING">` shell.
 *
 * Both providers are safe to render on the server: `TonConnectUIProvider`
 * returns a `null` instance when `window` is undefined, and
 * `HederaAppKitProvider` defers every browser-only import to `useEffect`.
 */
export const WalletPairingProviders = ({ children }: { children: ReactNode }) => (
  <TonConnectProvider>
    <HederaAppKitProvider>{children}</HederaAppKitProvider>
  </TonConnectProvider>
);

export default WalletPairingProviders;
