// Enlaces al explorador público. En la red simulada no hay explorador: todo da null.
const BASE = 'https://hashscan.io/testnet'

export const enlacesHashscan = Object.freeze({
  token: (id) => `${BASE}/token/${id}`,
  contract: (id) => `${BASE}/contract/${id}`,
  account: (id) => `${BASE}/account/${id}`,
  tx: (id) => `${BASE}/transaction/${encodeURIComponent(id)}`
})

export const sinEnlaces = Object.freeze({
  token: () => null,
  contract: () => null,
  account: () => null,
  tx: () => null
})
