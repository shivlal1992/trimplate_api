const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || '/api'
).replace(/\/+$/, '');

export function apiUrl(path) {
  return `${API_BASE_URL}/${String(path).replace(/^\/+/, '')}`;
}

export async function get(path, signal) {
  const response = await fetch(apiUrl(path), {
    headers: {
      Accept: 'application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(
      'Unable to load this section. Please try again.'
    );
  }

  const json = await response.json();

  if (!json.success) {
    throw new Error(
      'Unable to load this section. Please try again.'
    );
  }

  return json.data;
}

export function imageUrl(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return '';
  }

  value = value.trim().replace(/\\/g, '/');

  if (
    /^(food-items|special-menus|special-menu-meals)\//.test(value)
  ) {
    value = '/storage/' + value;
  }

  if (value.startsWith('storage/')) {
    value = '/' + value;
  }

  try {
    const backend = new URL(
      API_BASE_URL,
      window.location.origin
    );

    const url = new URL(
      value,
      window.location.origin
    );

    if (url.pathname.startsWith('/storage/')) {
      if (backend.origin === window.location.origin) {
        return url.pathname + url.search;
      }

      return new URL(
        url.pathname + url.search,
        backend.origin
      ).href;
    }

    if (
      url.protocol === 'https:' ||
      url.origin === window.location.origin
    ) {
      return url.href;
    }
  } catch {
    return '';
  }

  return '';
}