import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { RegistroArchivo } from '../src/registro/registro-archivo.js'
import { eventoDesdeContrato, TIPOS } from '../src/red/contrato.js'
import { RedSimulada } from '../src/red/red-simulada.js'
import { AlmacenLocal } from '../src/almacen/almacen-local.js'
import { Certificacion } from '../src/servicios/certificacion.js'
import { carpetaTemporal } from './helpers/servidor.js'

const nuevoRegistro = () => new RegistroArchivo(`${carpetaTemporal()}/data`)

describe('lectura del contrato', () => {
  test('traduce un evento del contrato al formato de la app', () => {
    const e = eventoDesdeContrato('0.0.9', { tipo: 1n, actor: 'Museo', detalle: 'Sala 2', fecha: 1_700_000_000n }, 1)
    assert.deepEqual(e, {
      sequenceNumber: 2,
      consensusTimestamp: '1700000000.000000000',
      data: { v: 1, type: 'EXHIBICION', tokenId: '0.0.9', serial: 1, actor: 'Museo', detail: 'Sala 2', date: '2023-11-14T22:13:20.000Z' }
    })
  })

  test('los tipos siguen el orden del enum del contrato', () => {
    assert.deepEqual(TIPOS, ['CERTIFICADO_EMITIDO', 'EXHIBICION', 'PRESTAMO', 'RESTAURACION', 'TASACION', 'VENTA'])
  })
})

describe('red simulada', () => {
  test('imita el token y las reglas del contrato', async () => {
    const registro = nuevoRegistro()
    const red = await new RedSimulada(registro).conectar()
    const token = await red.crearTokenObra({ nombre: 'Obra — Ana', memo: 'm', regaliaPct: 10 })
    assert.deepEqual([token.tokenId, token.royaltyCollector, red.contractId], ['0.0.5001', '0.0.1000', '0.0.1001'])
    assert.equal((await red.acunar(token.tokenId)).serial, 1)
    assert.equal(await red.leerDuenio(token.tokenId), '0.0.1000')

    const alta = { tokenId: token.tokenId, sha256: 'ab', titulo: 'Obra', artista: 'Ana', ficha: '{}', metadataUri: 'm' }
    assert.equal((await red.registrarObra(alta)).sequenceNumber, 1)
    await assert.rejects(red.registrarObra(alta), /ObraYaRegistrada/)
    await assert.rejects(red.publicarEvento('0.0.404', { type: 'EXHIBICION', actor: 'x', detail: 'y' }), /ObraInexistente/)

    assert.equal((await red.publicarEvento(token.tokenId, { type: 'EXHIBICION', actor: 'Museo', detail: 'Sala' })).sequenceNumber, 2)
    assert.equal((await red.publicarEvento(token.tokenId, { type: 'VENTA', actor: 'Galería', detail: 'Venta' })).sequenceNumber, 3)
    await assert.rejects(red.publicarEvento(token.tokenId, { type: 'VENTA', actor: 'G', detail: 'otra' }), /ObraYaVendida/)

    assert.deepEqual((await red.leerHistoria(token.tokenId)).map((e) => e.data.type), ['CERTIFICADO_EMITIDO', 'EXHIBICION', 'VENTA'])
    assert.equal((await red.leerObra(token.tokenId)).vendida, true)
    assert.deepEqual(await red.leerObrasRegistradas(), [token.tokenId])
    assert.equal(await red.leerToken('0.0.404'), null)
  })
})

describe('sincronización desde la red', () => {
  test('un servidor con el índice vacío recupera las obras desde el contrato', async () => {
    // Servidor A certifica, suma un evento y vende.
    const registroA = nuevoRegistro()
    const redA = new RedSimulada(registroA)
    const a = new Certificacion({ red: redA, almacen: new AlmacenLocal(registroA.carpetaMedios, 'https://h.app'), registro: registroA, urlPublica: 'https://h.app' })
    const archivo = { buffer: Buffer.from('foto'), originalname: 'f.jpg', mimetype: 'image/jpeg' }
    const obra = await a.emitir({ title: 'Deshielo', artist: 'Elena Vidart', year: '2025', technique: 'Óleo', royaltyPct: '12' }, archivo)
    await a.registrarEvento(obra.tokenId, { type: 'RESTAURACION', actor: 'Taller', detail: 'Limpieza' })
    await a.venderPorPrimeraVez(obra.tokenId, { buyerAccount: '0.0.77031', price: 'USD 950' })

    // Servidor B arranca con el disco vacío pero ve la misma red.
    const registroB = nuevoRegistro()
    registroB.estado.demoLedger = structuredClone(registroA.estado.demoLedger)
    const b = new Certificacion({ red: new RedSimulada(registroB), almacen: null, registro: registroB, urlPublica: 'https://h.app' })
    assert.deepEqual(await b.sincronizarDesdeLaRed(), { enLaRed: 1, recuperadas: 1 })
    assert.deepEqual(await b.sincronizarDesdeLaRed(), { enLaRed: 1, recuperadas: 0 }, 'no duplica')

    const recuperada = registroB.buscar(obra.tokenId)
    assert.equal(recuperada.title, 'Deshielo')
    assert.equal(recuperada.artist, 'Elena Vidart')
    assert.equal(recuperada.year, '2025')
    assert.equal(recuperada.technique, 'Óleo')
    assert.equal(recuperada.imageHash, obra.imageHash)
    assert.equal(recuperada.imageUri, obra.imageUri)
    assert.equal(recuperada.metadataUri, obra.metadataUri)
    assert.equal(recuperada.royaltyPct, 12)
    assert.equal(recuperada.owner, '0.0.77031')
    assert.equal(recuperada.sold, true)
    assert.deepEqual(recuperada.events.map((e) => e.data.type), ['CERTIFICADO_EMITIDO', 'RESTAURACION', 'VENTA'])

    const ficha = await b.ficha(obra.tokenId)
    assert.match(ficha.events[0].data.detail, /^Obra registrada por su autor\. Huella SHA-256 de la imagen: /)
    await assert.rejects(b.venderPorPrimeraVez(obra.tokenId, { buyerAccount: '0.0.5' }), /ya fue vendida/)
  })
})
