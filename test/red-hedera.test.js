// La lectura de RedHedera (eth_call por JSON-RPC) contra el contrato real corriendo en una EVM local.
import assert from 'node:assert/strict'
import http from 'node:http'
import { after, before, describe, test } from 'node:test'
import { PrivateKey, TokenId } from '@hiero-ledger/sdk'
import { RedHedera } from '../src/red/red-hedera.js'
import { cuenta, desplegar } from './helpers/evm-local.js'

const PLATAFORMA = cuenta(0x1001)
const TOKEN = '0.0.5001'
const direccion = (id) => `0x${TokenId.fromString(id).toSolidityAddress()}`

describe('RedHedera: lectura del contrato', () => {
  let servidor
  let red
  let llamadas = 0

  before(async () => {
    const contrato = await desplegar({ desde: PLATAFORMA })
    await contrato.enviar(PLATAFORMA, 'registrarObra', [direccion(TOKEN), '0x' + 'cd'.repeat(32), 'Deshielo', 'Elena Vidart', '{"year":"2025"}', 'https://h.app/media/ab12cd34.json'])
    await contrato.enviar(PLATAFORMA, 'registrarEvento', [direccion(TOKEN), 3, 'Taller Andino', 'Limpieza'])
    await contrato.enviar(PLATAFORMA, 'registrarVenta', [direccion(TOKEN), 'Galería', 'Venta primaria a 0.0.77 por USD 950.'])

    // JSON-RPC mínimo: responde eth_call ejecutando la llamada en la EVM local.
    servidor = http.createServer(async (req, res) => {
      let cuerpo = ''
      for await (const parte of req) cuerpo += parte
      const { id, params } = JSON.parse(cuerpo)
      llamadas++
      const funcion = contrato.abi.parseTransaction({ data: params[0].data })
      try {
        const resultado = await contrato.leer(funcion.name, [...funcion.args])
        res.end(JSON.stringify({ jsonrpc: '2.0', id, result: contrato.abi.encodeFunctionResult(funcion.name, resultado) }))
      } catch (e) {
        res.end(JSON.stringify({ jsonrpc: '2.0', id, error: { code: 3, message: `execution reverted: ${e.nombre}` } }))
      }
    })
    await new Promise((r) => servidor.listen(0, r))
    red = new RedHedera({
      id: '0.0.1000',
      clave: PrivateKey.generateECDSA().toStringDer(),
      contractId: '0.0.1001',
      rpcUrl: `http://localhost:${servidor.address().port}`
    })
  })
  after(() => {
    red?.cerrar()
    servidor?.close()
  })

  test('lista las obras del contrato con su ID de token de Hedera', async () => {
    assert.deepEqual(await red.leerObrasRegistradas(), [TOKEN])
  })

  test('lee la obra', async () => {
    const o = await red.leerObra(TOKEN)
    assert.equal(o.sha256, 'cd'.repeat(32))
    assert.equal(o.titulo, 'Deshielo')
    assert.equal(o.artista, 'Elena Vidart')
    assert.equal(o.ficha, '{"year":"2025"}')
    assert.equal(o.vendida, true)
    assert.ok(!Number.isNaN(Date.parse(o.fecha)))
  })

  test('lee la historia completa en una llamada', async () => {
    const antes = llamadas
    const historia = await red.leerHistoria(TOKEN)
    assert.equal(llamadas - antes, 1)
    assert.deepEqual(historia.map((e) => [e.sequenceNumber, e.data.type, e.data.actor]), [
      [1, 'CERTIFICADO_EMITIDO', 'Elena Vidart'],
      [2, 'RESTAURACION', 'Taller Andino'],
      [3, 'VENTA', 'Galería']
    ])
    assert.equal(historia[2].data.detail, 'Venta primaria a 0.0.77 por USD 950.')
    assert.match(historia[0].consensusTimestamp, /^\d+\.000000000$/)
  })

  test('una obra que no existe da una historia vacía y un error al leerla', async () => {
    assert.deepEqual(await red.leerHistoria('0.0.9999'), [])
    await assert.rejects(red.leerObra('0.0.9999'), /ObraInexistente/)
  })
})
