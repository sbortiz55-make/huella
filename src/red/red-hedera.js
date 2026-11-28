import {
  AccountId,
  Client,
  ContractExecuteTransaction,
  ContractId,
  CustomRoyaltyFee,
  Hbar,
  NftId,
  PrivateKey,
  TokenAirdropTransaction,
  TokenCreateTransaction,
  TokenId,
  TokenInfoQuery,
  TokenMintTransaction,
  TokenNftInfoQuery,
  TokenSupplyType,
  TokenType
} from '@hiero-ledger/sdk'
import { abi, eventoDesdeContrato, TIPOS } from './contrato.js'
import { enlacesHashscan } from './hashscan.js'

const SIMBOLO = 'HUELLA'
const MAX_BYTES_METADATA = 100
const GAS = Object.freeze({ registrarObra: 1_200_000, registrarEvento: 400_000, registrarVenta: 400_000 })
const recortar = (texto, max = 100) => texto.slice(0, max)
const direccionDeToken = (tokenId) => `0x${TokenId.fromString(tokenId).toSolidityAddress()}`
const tokenDeDireccion = (direccion) => TokenId.fromSolidityAddress(direccion.replace(/^0x/, '')).toString()

/**
 * Hedera Testnet de verdad:
 * - HTS: un NFT de edición única por obra, con la regalía del artista dentro del token.
 * - Smart contract RegistroDeHuellas: la huella de la imagen y la historia de cada obra,
 *   con reglas que la plataforma no puede saltear.
 * La verificación pública lee del contrato (JSON-RPC de Hedera) y del token (SDK), no de nuestro índice.
 */
export class RedHedera {
  modo = 'testnet'
  enlaces = enlacesHashscan
  #cliente
  #clave
  #rpcUrl
  #direccionContrato

  constructor({ id, clave, contractId, rpcUrl }) {
    this.operadorId = id
    this.contractId = contractId
    this.#clave = PrivateKey.fromString(clave)
    this.#cliente = Client.forTestnet().setOperator(AccountId.fromString(id), this.#clave)
    this.#rpcUrl = rpcUrl
    this.#direccionContrato = `0x${ContractId.fromString(contractId).toSolidityAddress()}`
  }

  async conectar() {
    return this
  }

  cerrar() {
    this.#cliente.close()
  }

  get #publica() {
    return this.#clave.publicKey
  }

  // ---------- Token Service ----------

  async crearTokenObra({ nombre, memo, regaliaPct, recaudador }) {
    const destino = recaudador || this.operadorId
    try {
      return await this.#emitirToken({ nombre, memo, regaliaPct, recaudador: destino })
    } catch (error) {
      if (destino === this.operadorId) throw error
      // La cuenta del artista no sirve como recaudadora (p. ej. no existe): la plataforma recauda en custodia.
      console.warn('[red] recaudador del artista rechazado; recauda la cuenta operadora:', error.message)
      const token = await this.#emitirToken({ nombre, memo, regaliaPct, recaudador: this.operadorId })
      return { ...token, royaltyFallback: true }
    }
  }

  async #emitirToken({ nombre, memo, regaliaPct, recaudador }) {
    // Sin fallback fee: HIP-904 no permite airdrop de NFTs que lo tengan, y la entrega al comprador es por airdrop.
    const regalia = new CustomRoyaltyFee()
      .setNumerator(Math.round(regaliaPct * 100))
      .setDenominator(10_000)
      .setFeeCollectorAccountId(AccountId.fromString(recaudador))

    const tx = await new TokenCreateTransaction()
      .setTokenName(recortar(nombre))
      .setTokenSymbol(SIMBOLO)
      .setTokenType(TokenType.NonFungibleUnique)
      .setSupplyType(TokenSupplyType.Finite)
      .setMaxSupply(1)
      .setDecimals(0)
      .setInitialSupply(0)
      .setTreasuryAccountId(AccountId.fromString(this.operadorId))
      .setAdminKey(this.#publica)
      .setSupplyKey(this.#publica)
      .setTokenMemo(recortar(memo))
      .setCustomFees([regalia])
      .setMaxTransactionFee(new Hbar(50))
      .execute(this.#cliente)
    const { tokenId } = await tx.getReceipt(this.#cliente)
    return { tokenId: tokenId.toString(), transactionId: tx.transactionId.toString(), royaltyCollector: recaudador }
  }

  async acunar(tokenId, uriMetadata) {
    const bytes = new TextEncoder().encode(uriMetadata)
    if (bytes.length > MAX_BYTES_METADATA) throw new Error('La URI de metadata supera 100 bytes')
    const tx = await new TokenMintTransaction()
      .setTokenId(tokenId)
      .addMetadata(bytes)
      .setMaxTransactionFee(new Hbar(20))
      .execute(this.#cliente)
    const { serials } = await tx.getReceipt(this.#cliente)
    return { serial: Number(serials[0].toString()), transactionId: tx.transactionId.toString() }
  }

  /**
   * Entrega del NFT desde la tesorería (HIP-904). Si el comprador no tiene asociación automática,
   * queda como airdrop pendiente y lo acepta desde su billetera.
   */
  async entregar(tokenId, serial, comprador) {
    const tx = await new TokenAirdropTransaction()
      .addNftTransfer(tokenId, serial, this.operadorId, comprador)
      .setTransactionMemo('huella-venta')
      .setMaxTransactionFee(new Hbar(5))
      .execute(this.#cliente)
    const registro = await tx.getRecord(this.#cliente).catch(() => null)
    return { transactionId: tx.transactionId.toString(), pending: (registro?.newPendingAirdrops?.length ?? 0) > 0 }
  }

  async leerDuenio(tokenId, serial) {
    const [nft] = await new TokenNftInfoQuery().setNftId(new NftId(TokenId.fromString(tokenId), serial)).execute(this.#cliente)
    return nft?.accountId?.toString() ?? null
  }

  async leerToken(tokenId) {
    const t = await new TokenInfoQuery().setTokenId(tokenId).execute(this.#cliente)
    if (t.isDeleted) return null
    const regalia = t.customFees.find((f) => f instanceof CustomRoyaltyFee)
    return {
      name: t.name,
      memo: t.tokenMemo,
      treasury: t.treasuryAccountId?.toString() ?? null,
      totalSupply: t.totalSupply.toString(),
      royalty: regalia
        ? {
            pct: (Number(regalia.numerator) / Number(regalia.denominator)) * 100,
            collector: regalia.feeCollectorAccountId?.toString() ?? null
          }
        : null
    }
  }

  // ---------- Smart contract: Registro de Huellas ----------

  async #ejecutar(funcion, args) {
    const datos = abi.encodeFunctionData(funcion, args)
    const tx = await new ContractExecuteTransaction()
      .setContractId(this.contractId)
      .setGas(GAS[funcion])
      .setFunctionParameters(Buffer.from(datos.slice(2), 'hex'))
      .setMaxTransactionFee(new Hbar(20))
      .execute(this.#cliente)
    await tx.getReceipt(this.#cliente)
    return tx.transactionId.toString()
  }

  /** Lectura gratuita por el JSON-RPC de Hedera (eth_call). */
  async #leer(funcion, args = []) {
    const res = await fetch(this.#rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'eth_call',
        params: [{ to: this.#direccionContrato, data: abi.encodeFunctionData(funcion, args) }, 'latest']
      })
    })
    const cuerpo = await res.json()
    if (cuerpo.error) throw new Error(`RPC: ${cuerpo.error.message}`)
    return abi.decodeFunctionResult(funcion, cuerpo.result)
  }

  async registrarObra({ tokenId, sha256, titulo, artista, ficha, metadataUri }) {
    const transactionId = await this.#ejecutar('registrarObra', [
      direccionDeToken(tokenId),
      `0x${sha256}`,
      titulo,
      artista,
      ficha,
      metadataUri
    ])
    return { sequenceNumber: 1, transactionId }
  }

  async publicarEvento(tokenId, evento) {
    const token = direccionDeToken(tokenId)
    const transactionId =
      evento.type === 'VENTA'
        ? await this.#ejecutar('registrarVenta', [token, evento.actor, evento.detail])
        : await this.#ejecutar('registrarEvento', [token, TIPOS.indexOf(evento.type), evento.actor, evento.detail])
    return { transactionId }
  }

  async leerHistoria(tokenId) {
    const [eventos] = await this.#leer('historia', [direccionDeToken(tokenId)])
    return eventos.map((e, i) => eventoDesdeContrato(tokenId, e, i))
  }

  async leerObrasRegistradas() {
    const [cantidad] = await this.#leer('cantidadDeObras')
    const tokens = []
    for (let i = 0n; i < cantidad; i++) tokens.push(tokenDeDireccion((await this.#leer('tokenEn', [i]))[0]))
    return tokens
  }

  async leerObra(tokenId) {
    const o = await this.#leer('obra', [direccionDeToken(tokenId)])
    return {
      sha256: o.sha256Imagen.replace(/^0x/, ''),
      titulo: o.titulo,
      artista: o.artista,
      ficha: o.ficha,
      metadataUri: o.metadataUri,
      fecha: new Date(Number(o.fecha) * 1000).toISOString(),
      vendida: o.vendida
    }
  }
}
