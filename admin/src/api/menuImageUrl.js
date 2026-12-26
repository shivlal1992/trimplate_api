// Image presentation only: never change the stored image URL or upload payload.
// Laravel storage links can be returned with the old host or HTTP scheme.
export function menuImageUrl(value, base, origin) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    let path = value.trim().replace(/\\/g, '/');
    if (/^(food-items|special-menus|special-menu-meals)\//.test(path)) path = '/storage/' + path;
    if (path.startsWith('storage/')) path = '/' + path;
    const api = new URL(base || '/api', origin);
    const image = new URL(path, origin);
    if (!['https:', 'http:'].includes(image.protocol)) return '';
    if (image.pathname.startsWith('/storage/')) return new URL(image.pathname + image.search, api.origin).href;
    if (image.protocol === 'https:' || image.origin === new URL(origin).origin) return image.href;
    return '';
  } catch { return ''; }
}
