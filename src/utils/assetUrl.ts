/**
 * Resolves a static asset path safely across root hosting (/),
 * relative builds (./), and GitHub Pages subpaths (/repo-name/).
 */
export function resolveAssetPath(relativePath: string, baseUrl?: string): string {
  const rawBase =
    baseUrl ??
    ((import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? './');
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanPath = relativePath.replace(/^\/+/, '');
  return `${normalizedBase}${cleanPath}`;
}

export const assetUrl = (relativePath: string): string => resolveAssetPath(relativePath);
