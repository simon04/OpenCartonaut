/// <reference path="./env.d.ts" />
import { expandUrl } from "ol/uri";
import { STORE, defaultInterpreter } from "./store";

/**
 * Returns the origins a URL (template) may request, resolving ranges such as {a-c} like OpenLayers.
 * Other placeholders are kept, thus an origin containing any never equals a trusted one.
 */
export function getOrigins(url: string, base: string): string[] {
  const range = url.match(/\{(\d+)-(\d+)\}/);
  if (range && Number(range[2]) - Number(range[1]) > 100) {
    throw new Error(`Too many hosts in URL ${url}`);
  }
  const origins = expandUrl(url).map((u) => {
    const { protocol, origin } = new URL(u, base);
    if (protocol !== "https:" && protocol !== "http:") {
      throw new Error(`Unsupported URL ${url}`);
    }
    return origin;
  });
  return [...new Set(origins)];
}

/**
 * Queries and styles can come from a shared link, so ask before contacting an unknown server.
 * @throws if the user declines
 */
export function ensureTrusted(url: string, purpose: string) {
  const trusted = [
    location.origin,
    new URL(defaultInterpreter).origin,
    new URL(STORE.interpreter, document.baseURI).origin,
    "https://tile.openstreetmap.org",
    ...STORE.trustedOrigins,
  ];
  const unknown = getOrigins(url, document.baseURI).filter((origin) => !trusted.includes(origin));
  if (!unknown.length) return;
  const hosts = unknown.join("\n");
  if (
    !confirm(
      `Allow requests to this server for ${purpose}?\n\n${hosts}\n\nIt will learn your IP address and the map area you view. Your choice is remembered.`,
    )
  ) {
    throw new Error(`Server not allowed: ${unknown.join(", ")}`);
  }
  STORE.trustedOrigins = [...STORE.trustedOrigins, ...unknown];
}
