// Interfaz del contrato RegistroDeHuellas y traducción de sus datos al formato de la app.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Interface } from 'ethers'

const ARTEFACTO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'contratos', 'RegistroDeHuellas.json')

export const artefacto = JSON.parse(fs.readFileSync(ARTEFACTO, 'utf8'))
export const abi = new Interface(artefacto.abi)

/** Mismo orden que el enum Tipo del contrato. */
export const TIPOS = Object.freeze(['CERTIFICADO_EMITIDO', 'EXHIBICION', 'PRESTAMO', 'RESTAURACION', 'TASACION', 'VENTA'])

/** Fecha del bloque (segundos) con el formato de consenso de Hedera: segundos.nanosegundos */
export const marcaDeBloque = (segundos) => `${BigInt(segundos)}.000000000`

/** Un evento leído del contrato, con la forma que usa el resto de la app. */
export function eventoDesdeContrato(tokenId, e, indice) {
  const segundos = Number(e.fecha)
  return {
    sequenceNumber: indice + 1,
    consensusTimestamp: marcaDeBloque(segundos),
    data: {
      v: 1,
      type: TIPOS[Number(e.tipo)] ?? 'DESCONOCIDO',
      tokenId,
      serial: 1,
      actor: e.actor,
      detail: e.detalle,
      date: new Date(segundos * 1000).toISOString()
    }
  }
}
