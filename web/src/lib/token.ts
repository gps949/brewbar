const KEY = "brewbar.token";

/**
 * Resolve the session token: prefer the `?token=` the launcher put in the URL
 * (then persist it and strip it from the address bar), else fall back to the
 * previously stored value.
 */
export function resolveToken(): string {
  const url = new URL(window.location.href);
  const fromUrl = url.searchParams.get("token");
  if (fromUrl) {
    localStorage.setItem(KEY, fromUrl);
    url.searchParams.delete("token");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
    return fromUrl;
  }
  return localStorage.getItem(KEY) ?? "";
}

export function getToken(): string {
  return localStorage.getItem(KEY) ?? "";
}
