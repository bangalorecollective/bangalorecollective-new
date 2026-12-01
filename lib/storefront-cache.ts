export async function refreshStorefrontCache() {
  const response = await fetch("/api/storefront-cache", {
    method: "POST",
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error(`Storefront cache refresh failed (${response.status})`);
  }
}
