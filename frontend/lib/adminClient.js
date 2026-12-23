/** Small fetch helper for the admin panel: JSON in, JSON out, one error shape, 401 signalling. */
export class AdminUnauthenticated extends Error {
  constructor(message = 'Admin login required') {
    super(message || 'Admin login required')
    this.name = 'AdminUnauthenticated'
    this.status = 401
  }
}

export async function adminFetch(url, options = {}) {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData
  const headers = options.body && !isForm ? { 'content-type': 'application/json', ...(options.headers ?? {}) } : options.headers
  const res = await fetch(url, {
    cache: 'no-store',
    ...options,
    headers,
  })
  let data = {}
  try {
    data = await res.json()
  } catch {
    /* non json */
  }
  if (res.status === 401) throw new AdminUnauthenticated(data.error)
  if (!res.ok || data.ok === false) {
    const error = new Error(data.error || `Request failed (${res.status})`)
    error.status = res.status
    error.canOverride = Boolean(data.canOverride)
    error.errors = data.errors
    throw error
  }
  return data
}

export async function adminGet(url) {
  return adminFetch(url)
}

export async function adminSend(url, method, body) {
  return adminFetch(url, { method, body: JSON.stringify(body) })
}

export const INR = (value) => `₹${Math.round(Number(value) || 0).toLocaleString('en-IN')}`
