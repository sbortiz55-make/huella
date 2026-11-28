import { fileURLToPath } from 'node:url'
import { AlmacenLocal } from './almacen/almacen-local.js'
import { leerConfig } from './config.js'
import { crearApp } from './http/app.js'
import { RegistroArchivo } from './registro/registro-archivo.js'
import { RedSimulada } from './red/red-simulada.js'
import { Certificacion } from './servicios/certificacion.js'

/** Elige la red: Testnet si hay credenciales de operador, si no, la simulada. */
async function abrirRed(config, registro) {
  if (!config.enTestnet) return new RedSimulada(registro).conectar()
  if (!config.contractId) {
    throw new Error('Falta CONTRACT_ID en .env. Publicá el contrato con: npm run desplegar-contrato')
  }
  // Import diferido: el SDK de Hedera solo se carga cuando hay credenciales.
  const { RedHedera } = await import('./red/red-hedera.js')
  return new RedHedera({ ...config.operador, contractId: config.contractId, rpcUrl: config.rpcUrl }).conectar()
}

export async function iniciar(env = process.env) {
  const config = leerConfig(env)
  const registro = new RegistroArchivo(config.carpetaDatos)
  const red = await abrirRed(config, registro)
  const almacen = new AlmacenLocal(registro.carpetaMedios, config.urlPublica)
  const certificacion = new Certificacion({ red, almacen, registro, urlPublica: config.urlPublica })

  if (config.enTestnet) {
    try {
      const { enLaRed, recuperadas } = await certificacion.sincronizarDesdeLaRed()
      console.log(`Registro de Huellas ${red.contractId}: ${enLaRed} obras en la red, ${recuperadas} recuperadas al índice`)
    } catch (error) {
      console.warn('[red] no se pudo sincronizar con el contrato:', error.message)
    }
  }

  const carpetaCatalogo = fileURLToPath(new URL('../catalogo', import.meta.url))
  const app = crearApp({ config, certificacion, carpetaMedios: registro.carpetaMedios, carpetaCatalogo })
  return new Promise((resolve) => {
    const servidor = app.listen(config.puerto, () => {
      console.log(`HUELLA en ${config.urlPublica} — modo ${red.modo} — operador ${red.operadorId} — contrato ${red.contractId}`)
      resolve(servidor)
    })
  })
}
