// Eventos que forman la historia (procedencia) de una obra. Cada uno queda escrito en el contrato Registro de Huellas.
import { FORMATO_CUENTA, ErrorDeValidacion } from './obra.js'

const VERSION = 1

export const TIPOS_DE_EVENTO = Object.freeze({
  EXHIBICION: 'manual',
  PRESTAMO: 'manual',
  RESTAURACION: 'manual',
  TASACION: 'manual',
  VENTA: 'sistema',
  CERTIFICADO_EMITIDO: 'sistema'
})

/** Tipos que una galería puede cargar a mano (la emisión y la venta las genera la plataforma). */
export const esEventoManual = (tipo) => TIPOS_DE_EVENTO[tipo] === 'manual'

const base = (obra, type) => ({ v: VERSION, type, tokenId: obra.tokenId, serial: obra.serial })

export function eventoDeEmision(obra, { artista, sha256, fecha }) {
  return {
    ...base(obra, 'CERTIFICADO_EMITIDO'),
    actor: artista,
    detail: `Obra registrada por su autor. Huella SHA-256 de la imagen: ${sha256.slice(0, 16)}…`,
    sha256,
    date: fecha
  }
}

/** @throws {ErrorDeValidacion} */
export function eventoManual(obra, campos, fecha = new Date().toISOString()) {
  const tipo = String(campos.type || '')
  if (!esEventoManual(tipo)) throw new ErrorDeValidacion('Tipo de evento no válido')
  return {
    ...base(obra, tipo),
    actor: String(campos.actor || '').slice(0, 120),
    detail: String(campos.detail || '').slice(0, 400),
    date: campos.date || fecha
  }
}

/** @throws {ErrorDeValidacion} */
export function cuentaDelComprador(valor) {
  const cuenta = String(valor || '').trim()
  if (!FORMATO_CUENTA.test(cuenta)) {
    throw new ErrorDeValidacion('La cuenta del comprador debe tener el formato 0.0.12345')
  }
  return cuenta
}

export function eventoDeVenta(obra, { comprador, vendedor, precio, entrega, fecha = new Date().toISOString() }) {
  const pendiente = entrega.pending ? ' Pendiente de aceptación en la billetera del comprador.' : ''
  return {
    ...base(obra, 'VENTA'),
    actor: String(vendedor || 'Galería').slice(0, 120),
    detail: `Venta primaria a ${comprador}${precio ? ` por ${precio}` : ''}.${pendiente}`,
    to: comprador,
    transferTx: entrega.transactionId,
    date: fecha
  }
}

/** Copia local de un evento recién publicado, para mostrar hasta que la lectura pública lo refleje. */
export function copiaLocal(publicado, evento, consensusTimestamp) {
  return { ...publicado, data: evento, consensusTimestamp }
}

/** Marca de tiempo con el formato de consenso de Hedera: segundos.nanosegundos */
export function marcaDeConsenso(ms = Date.now()) {
  return (ms / 1000).toFixed(9)
}
