import { TIPOS } from './contrato.js'
import { sinEnlaces } from './hashscan.js'

const OPERADOR_SIMULADO = '0.0.1000'
const CONTRATO_SIMULADO = '0.0.1001'
const PRIMER_ID = 5000
const segundos = () => Math.floor(Date.now() / 1000)

/**
 * Red de ensayo sin conexión, con la misma interfaz que RedHedera. Imita el token HTS y
 * las reglas del contrato RegistroDeHuellas. Guarda su estado dentro del registro, en `demoLedger`.
 * La entrega de la hackatón corre en Testnet (OPERATOR_ID, OPERATOR_KEY y CONTRACT_ID).
 */
export class RedSimulada {
  modo = 'simulado'
  enlaces = sinEnlaces
  operadorId = OPERADOR_SIMULADO
  contractId = CONTRATO_SIMULADO
  #registro

  constructor(registro) {
    this.#registro = registro
  }

  async conectar() {
    return this
  }

  get #libro() {
    const libro = (this.#registro.estado.demoLedger ??= { counter: PRIMER_ID })
    libro.tokens ??= {}
    libro.obras ??= {}
    libro.historias ??= {}
    return libro
  }

  #transaccion() {
    return `${OPERADOR_SIMULADO}@${(Date.now() / 1000).toFixed(9)}`
  }

  #anotar(resultado) {
    this.#registro.guardar()
    return resultado
  }

  #asentar(tokenId, tipo, actor, detalle) {
    const historia = (this.#libro.historias[tokenId] ??= [])
    historia.push({ tipo: TIPOS.indexOf(tipo), actor, detalle, fecha: segundos() })
    return historia.length
  }

  async crearTokenObra({ nombre, memo, regaliaPct, recaudador }) {
    this.#libro.counter += 1
    const tokenId = `0.0.${this.#libro.counter}`
    const collector = recaudador || OPERADOR_SIMULADO
    this.#libro.tokens[tokenId] = { name: nombre, memo, owner: null, royalty: { pct: regaliaPct, collector } }
    return this.#anotar({ tokenId, transactionId: this.#transaccion(), royaltyCollector: collector })
  }

  async acunar(tokenId) {
    this.#libro.tokens[tokenId].owner = OPERADOR_SIMULADO
    return this.#anotar({ serial: 1, transactionId: this.#transaccion() })
  }

  async entregar(tokenId, _serial, comprador) {
    this.#libro.tokens[tokenId].owner = comprador
    return this.#anotar({ transactionId: this.#transaccion(), pending: false })
  }

  async registrarObra({ tokenId, sha256, titulo, artista, ficha, metadataUri }) {
    if (this.#libro.obras[tokenId]) throw new Error('El contrato rechazó la operación: ObraYaRegistrada')
    this.#libro.obras[tokenId] = { sha256, titulo, artista, ficha, metadataUri, fecha: segundos(), vendida: false }
    const sequenceNumber = this.#asentar(tokenId, 'CERTIFICADO_EMITIDO', artista, '')
    return this.#anotar({ sequenceNumber, transactionId: this.#transaccion() })
  }

  async publicarEvento(tokenId, evento) {
    const obra = this.#libro.obras[tokenId]
    if (!obra) throw new Error('El contrato rechazó la operación: ObraInexistente')
    if (evento.type === 'VENTA') {
      if (obra.vendida) throw new Error('El contrato rechazó la operación: ObraYaVendida')
      obra.vendida = true
    }
    const sequenceNumber = this.#asentar(tokenId, evento.type, evento.actor, evento.detail)
    return this.#anotar({ sequenceNumber, transactionId: this.#transaccion() })
  }

  async leerHistoria(tokenId) {
    return (this.#libro.historias[tokenId] ?? []).map((e, i) => ({
      sequenceNumber: i + 1,
      consensusTimestamp: `${e.fecha}.000000000`,
      data: {
        v: 1,
        type: TIPOS[e.tipo],
        tokenId,
        serial: 1,
        actor: e.actor,
        detail: e.detalle,
        date: new Date(e.fecha * 1000).toISOString()
      }
    }))
  }

  async leerObrasRegistradas() {
    return Object.keys(this.#libro.obras)
  }

  async leerObra(tokenId) {
    const o = this.#libro.obras[tokenId]
    return o ? { ...o, fecha: new Date(o.fecha * 1000).toISOString() } : null
  }

  async leerDuenio(tokenId) {
    return this.#libro.tokens[tokenId]?.owner ?? null
  }

  async leerToken(tokenId) {
    const token = this.#libro.tokens[tokenId]
    if (!token) return null
    return { name: token.name, memo: token.memo, treasury: OPERADOR_SIMULADO, totalSupply: '1', royalty: token.royalty }
  }
}
