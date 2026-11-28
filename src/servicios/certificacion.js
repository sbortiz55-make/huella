import crypto from 'node:crypto'
import path from 'node:path'
import { fichaParaContrato, metadataHip412, obraDesdeLaRed, registroDeObra, validarAlta, vistaPublica } from '../dominio/obra.js'
import {
  copiaLocal,
  cuentaDelComprador,
  eventoDeEmision,
  eventoDeVenta,
  eventoManual,
  marcaDeConsenso as ahora
} from '../dominio/procedencia.js'

export class ObraNoEncontrada extends Error {
  constructor() {
    super('No hay ninguna obra con ese token')
  }
}

export class ObraYaVendida extends Error {
  constructor() {
    super('Esta obra ya fue vendida. Las reventas se hacen desde la billetera del dueño y pagan regalía automática.')
  }
}

/**
 * Casos de uso de Huella. Coordina la red (Hedera o simulada), el almacén de archivos
 * y el índice local; no sabe nada de HTTP.
 */
export class Certificacion {
  constructor({ red, almacen, registro, urlPublica }) {
    this.red = red
    this.almacen = almacen
    this.registro = registro
    this.urlPublica = urlPublica
  }

  get enlaces() {
    return this.red.enlaces
  }

  publica(obra) {
    return vistaPublica(obra, this.enlaces)
  }

  listar() {
    return [...this.registro.obras].reverse().map((obra) => this.publica(obra))
  }

  #obra(tokenId) {
    const obra = this.registro.buscar(tokenId)
    if (!obra) throw new ObraNoEncontrada()
    return obra
  }

  /** El primer evento lo escribe el contrato sin detalle: se completa con la huella de la imagen. */
  #completar(obra, eventos) {
    return eventos.map((e) =>
      e.data.type === 'CERTIFICADO_EMITIDO' && !e.data.detail
        ? { ...e, data: eventoDeEmision(obra, { artista: e.data.actor, sha256: obra.imageHash, fecha: e.data.date }) }
        : e
    )
  }

  /** Emite el certificado: token con regalía, mint y registro de la obra en el contrato. */
  async emitir(campos, archivo) {
    const alta = validarAlta(campos, archivo)
    const id = crypto.randomUUID().slice(0, 8)
    const sha256 = crypto.createHash('sha256').update(archivo.buffer).digest('hex')
    const extension = path.extname(archivo.originalname || '.png') || '.png'
    const imagen = await this.almacen.guardarImagen(archivo.buffer, `${id}${extension}`, archivo.mimetype)
    const { contractId } = this.red

    const token = await this.red.crearTokenObra({
      nombre: `${alta.titulo} — ${alta.artista}`,
      memo: `HUELLA|registro:${contractId}`,
      regaliaPct: alta.regaliaPct,
      recaudador: alta.cuentaArtista
    })
    const metadata = metadataHip412(alta, { imagenUri: imagen.uri, tipo: archivo.mimetype, sha256, contractId, urlPublica: this.urlPublica })
    const metadataUri = await this.almacen.guardarMetadata(metadata, id)
    const { serial } = await this.red.acunar(token.tokenId, metadataUri)

    const ids = { tokenId: token.tokenId, serial }
    const publicado = await this.red.registrarObra({
      tokenId: token.tokenId,
      sha256,
      titulo: alta.titulo,
      artista: alta.artista,
      ficha: fichaParaContrato(alta, imagen.uri),
      metadataUri
    })
    const primerEvento = eventoDeEmision(ids, { artista: alta.artista, sha256, fecha: new Date().toISOString() })

    const obra = registroDeObra(alta, {
      id,
      ...ids,
      contractId,
      recaudador: token.royaltyCollector,
      recaudadorDeRespaldo: token.royaltyFallback || false,
      sha256,
      imagenUri: imagen.uri,
      metadataUri,
      transaccion: token.transactionId,
      duenio: this.red.operadorId,
      fecha: new Date().toISOString()
    })
    obra.events.push(copiaLocal(publicado, primerEvento, ahora()))
    this.registro.agregar(obra)
    return obra
  }

  /** Ficha con verificación: dueño, token e historia se leen de la red cuando se puede. */
  async ficha(tokenId) {
    const obra = this.#obra(tokenId)
    const [historiaEnRed, duenio, token] = await Promise.all([
      this.red.leerHistoria(obra.tokenId).catch(() => []),
      this.red.leerDuenio(obra.tokenId, obra.serial).catch(() => null),
      this.red.leerToken(obra.tokenId).catch(() => null)
    ])
    // La lectura pública puede tardar unos segundos en ver lo recién escrito: hasta entonces vale la copia local.
    const redAlDia = historiaEnRed.length >= obra.events.length
    const historia = this.#completar(obra, redAlDia ? historiaEnRed : obra.events).map((evento) => ({
      ...evento,
      link: evento.transactionId ? this.enlaces.tx(evento.transactionId) : null
    }))
    const enTesoreria = !duenio || duenio === this.red.operadorId
    return {
      work: this.publica({ ...obra, owner: enTesoreria ? obra.owner : duenio }),
      events: historia,
      verifiedOnChain: this.red.modo === 'testnet' && Boolean(token) && redAlDia,
      chain: token,
      treasury: this.red.operadorId
    }
  }

  async registrarEvento(tokenId, campos) {
    const obra = this.#obra(tokenId)
    const evento = eventoManual(obra, campos)
    const publicado = await this.red.publicarEvento(obra.tokenId, evento)
    const asiento = { sequenceNumber: publicado.sequenceNumber ?? obra.events.length + 1, transactionId: publicado.transactionId }
    obra.events.push(copiaLocal(asiento, evento, ahora()))
    this.registro.guardar()
    return asiento
  }

  /** Venta primaria: el NFT sale de la tesorería hacia el coleccionista y el contrato la asienta una sola vez. */
  async venderPorPrimeraVez(tokenId, { buyerAccount, seller, price }) {
    const obra = this.#obra(tokenId)
    const comprador = cuentaDelComprador(buyerAccount)
    if (obra.sold || obra.owner !== this.red.operadorId) throw new ObraYaVendida()

    const entrega = await this.red.entregar(obra.tokenId, obra.serial, comprador)
    const evento = eventoDeVenta(obra, { comprador, vendedor: seller, precio: price, entrega })
    const publicado = await this.red.publicarEvento(obra.tokenId, evento)
    obra.owner = comprador
    obra.sold = true
    obra.events.push(
      copiaLocal({ sequenceNumber: publicado.sequenceNumber ?? obra.events.length + 1, transactionId: publicado.transactionId }, evento, ahora())
    )
    this.registro.guardar()
    return { pending: entrega.pending, transferLink: this.enlaces.tx(entrega.transactionId) }
  }

  /**
   * Suma al índice local las obras que están en el contrato y faltan acá.
   * Así un servidor con el disco vacío recupera todo el catálogo desde Hedera.
   */
  async sincronizarDesdeLaRed() {
    const tokens = await this.red.leerObrasRegistradas()
    let nuevas = 0
    for (const tokenId of tokens) {
      if (this.registro.buscar(tokenId)) continue
      const [obra, token, duenio, historia] = await Promise.all([
        this.red.leerObra(tokenId),
        this.red.leerToken(tokenId).catch(() => null),
        this.red.leerDuenio(tokenId, 1).catch(() => null),
        this.red.leerHistoria(tokenId)
      ])
      if (!obra || !token) continue // token borrado o inexistente
      this.registro.obras.push(
        obraDesdeLaRed({ tokenId, contractId: this.red.contractId, obra, token, duenio, historia, operadorId: this.red.operadorId })
      )
      nuevas++
    }
    if (nuevas) this.registro.guardar()
    return { enLaRed: tokens.length, recuperadas: nuevas }
  }
}
