// Pruebas del contrato RegistroDeHuellas en una EVM local.
import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'
import { cuenta, desplegar } from './helpers/evm-local.js'

const PLATAFORMA = cuenta(0x1001)
const GALERIA = cuenta(0x2002)
const EXTRANIO = cuenta(0x3003)
const TOKEN = cuenta(0xb1a8f7) // dirección EVM de un token HTS (0.0.11643127)
const OTRO_TOKEN = cuenta(0xb1a8f8)
const SHA = '0x' + 'ab'.repeat(32)
const TIPO = { CERTIFICADO_EMITIDO: 0, EXHIBICION: 1, PRESTAMO: 2, RESTAURACION: 3, TASACION: 4, VENTA: 5 }

const rechaza = (promesa, nombre) => assert.rejects(promesa, (e) => e.nombre === nombre)

describe('RegistroDeHuellas', () => {
  let c

  before(async () => {
    c = await desplegar({ desde: PLATAFORMA })
  })

  test('quien despliega es el dueño y ya es galería', async () => {
    assert.equal((await c.leer('duenio'))[0].toLowerCase(), PLATAFORMA)
    assert.equal((await c.leer('esGaleria', [PLATAFORMA]))[0], true)
    assert.equal((await c.leer('esGaleria', [GALERIA]))[0], false)
  })

  test('solo el dueño habilita galerías', async () => {
    await rechaza(c.enviar(EXTRANIO, 'habilitarGaleria', [EXTRANIO, true]), 'SoloDuenio')
    await c.enviar(PLATAFORMA, 'habilitarGaleria', [GALERIA, true])
    assert.equal((await c.leer('esGaleria', [GALERIA]))[0], true)
  })

  test('alguien que no es galería no puede registrar obras', async () => {
    await rechaza(c.enviar(EXTRANIO, 'registrarObra', [TOKEN, SHA, 'T', 'A', '{}', 'ipfs://x']), 'SoloGaleria')
  })

  test('registra una obra y su primer evento', async () => {
    const { logs } = await c.enviar(GALERIA, 'registrarObra', [TOKEN, SHA, 'Deshielo', 'Elena Vidart', '{"year":"2025"}', 'ipfs://meta'])
    assert.equal(logs.length, 2, 'ObraRegistrada + EventoRegistrado')
    assert.equal((await c.leer('cantidadDeObras'))[0], 1n)
    assert.equal((await c.leer('tokenEn', [0]))[0].toLowerCase(), TOKEN)

    const o = await c.leer('obra', [TOKEN])
    assert.equal(o.sha256Imagen, SHA)
    assert.equal(o.titulo, 'Deshielo')
    assert.equal(o.artista, 'Elena Vidart')
    assert.equal(o.ficha, '{"year":"2025"}')
    assert.equal(o.metadataUri, 'ipfs://meta')
    assert.equal(o.galeria.toLowerCase(), GALERIA)
    assert.ok(o.fecha > 0n)
    assert.equal(o.vendida, false)

    assert.equal((await c.leer('cantidadDeEventos', [TOKEN]))[0], 1n)
    const e = await c.leer('evento', [TOKEN, 0])
    assert.equal(Number(e.tipo), TIPO.CERTIFICADO_EMITIDO)
    assert.equal(e.actor, 'Elena Vidart')
    assert.equal(e.firmante.toLowerCase(), GALERIA)
  })

  test('una obra no se registra dos veces', async () => {
    await rechaza(c.enviar(GALERIA, 'registrarObra', [TOKEN, SHA, 'Copia', 'Otra', '{}', 'x']), 'ObraYaRegistrada')
  })

  test('los eventos manuales se suman en orden', async () => {
    await c.enviar(GALERIA, 'registrarEvento', [TOKEN, TIPO.EXHIBICION, 'Museo de Arte de Altura', 'Sala 2'])
    await c.enviar(PLATAFORMA, 'registrarEvento', [TOKEN, TIPO.TASACION, 'Bermúdez & Paz', 'USD 4.200'])
    assert.equal((await c.leer('cantidadDeEventos', [TOKEN]))[0], 3n)
    const e = await c.leer('evento', [TOKEN, 2])
    assert.equal(Number(e.tipo), TIPO.TASACION)
    assert.equal(e.detalle, 'USD 4.200')
    assert.ok((await c.leer('evento', [TOKEN, 2])).fecha > (await c.leer('evento', [TOKEN, 1])).fecha)
  })

  test('la historia completa se lee en una sola llamada', async () => {
    const [eventos] = await c.leer('historia', [TOKEN])
    assert.deepEqual(eventos.map((e) => Number(e.tipo)), [TIPO.CERTIFICADO_EMITIDO, TIPO.EXHIBICION, TIPO.TASACION])
    assert.equal(eventos[1].actor, 'Museo de Arte de Altura')
    assert.deepEqual(await c.leer('historia', [OTRO_TOKEN]).then((r) => [...r[0]]), [])
  })

  test('la emisión y la venta no se cargan como eventos manuales', async () => {
    await rechaza(c.enviar(GALERIA, 'registrarEvento', [TOKEN, TIPO.VENTA, 'x', 'y']), 'TipoNoPermitido')
    await rechaza(c.enviar(GALERIA, 'registrarEvento', [TOKEN, TIPO.CERTIFICADO_EMITIDO, 'x', 'y']), 'TipoNoPermitido')
  })

  test('no se registran eventos ni ventas de obras inexistentes', async () => {
    await rechaza(c.enviar(GALERIA, 'registrarEvento', [OTRO_TOKEN, TIPO.EXHIBICION, 'x', 'y']), 'ObraInexistente')
    await rechaza(c.enviar(GALERIA, 'registrarVenta', [OTRO_TOKEN, 'x', 'y']), 'ObraInexistente')
    await rechaza(c.leer('obra', [OTRO_TOKEN]), 'ObraInexistente')
  })

  test('la venta primaria se asienta una sola vez', async () => {
    await c.enviar(GALERIA, 'registrarVenta', [TOKEN, 'Galería Pasaje Sur', 'Venta primaria a 0.0.77031 por USD 950.'])
    assert.equal((await c.leer('obra', [TOKEN])).vendida, true)
    assert.equal(Number((await c.leer('evento', [TOKEN, 3])).tipo), TIPO.VENTA)
    await rechaza(c.enviar(GALERIA, 'registrarVenta', [TOKEN, 'x', 'y']), 'ObraYaVendida')
  })

  test('una galería deshabilitada ya no puede escribir', async () => {
    await c.enviar(PLATAFORMA, 'habilitarGaleria', [GALERIA, false])
    await rechaza(c.enviar(GALERIA, 'registrarEvento', [TOKEN, TIPO.PRESTAMO, 'x', 'y']), 'SoloGaleria')
  })
})
