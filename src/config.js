/**
 * Toda la configuración de Huella sale de acá: el resto del código no lee process.env.
 * @param {NodeJS.ProcessEnv} env
 */
export function leerConfig(env = process.env) {
  const puerto = Number(env.PORT || 3000)
  const operador = env.OPERATOR_ID && env.OPERATOR_KEY ? { id: env.OPERATOR_ID, clave: env.OPERATOR_KEY } : null
  return Object.freeze({
    puerto,
    urlPublica: env.PUBLIC_URL || `http://localhost:${puerto}`,
    operador,
    enTestnet: operador !== null,
    contractId: env.CONTRACT_ID || null,
    rpcUrl: env.HEDERA_RPC_URL || 'https://testnet.hashio.io/api',
    claveGaleria: env.ADMIN_PASSWORD || null,
    carpetaDatos: 'data'
  })
}
