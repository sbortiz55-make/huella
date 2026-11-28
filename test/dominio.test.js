import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  ErrorDeValidacion,
  fichaParaContrato,
  metadataHip412,
  normalizarRegalia,
  obraDesdeLaRed,
  validarAlta,
  vistaPublica
} from '../src/dominio/obra.js'
import {
  cuentaDelComprador,
  esEventoManual,
  eventoDeEmision,
  eventoDeVenta,
  eventoManual,
  marcaDeConsenso
} from '../src/dominio/procedencia.js'
import { enlacesHashscan, sinEnlaces } from '../src/red/hashscan.js'

const FOTO = { buffer: Buffer.from('x') }
const obra = { tokenId: '0.0.20', serial: 1 }

describe('regalía', () => {
  test('se acota entre 0 y 50 y por defecto es 10', () => {
    assert.equal(normalizarRegalia(undefined), 10)
    assert.equal(normalizarRegalia(''), 10)
    assert.equal(normalizarRegalia('0'), 0, 'el formulario manda texto: "0" es una regalía de cero')
    assert.equal(normalizarRegalia('7.5'), 7.5)
    assert.equal(normalizarRegalia(99), 50)
    assert.equal(normalizarRegalia(-1), 0)
  })

  test('un valor que no es número cae al valor por defecto', () => {
    assert.equal(normalizarRegalia('mucho'), 10)
  })
})

describe('alta de obra', () => {
  test('limpia los textos y deja la cuenta opcional en null', () => {
    const alta = validarAlta({ title: ' Acequia ', artist: ' Martín ', royaltyPct: '12' }, FOTO)
    assert.equal(alta.titulo, 'Acequia')
    assert.equal(alta.artista, 'Martín')
    assert.equal(alta.cuentaArtista, null)
    assert.equal(alta.regaliaPct, 12)
    assert.equal(alta.anio, '')
  })

  test('rechaza datos faltantes o una cuenta mal escrita', () => {
    assert.throws(() => validarAlta({ artist: 'A' }, FOTO), ErrorDeValidacion)
    assert.throws(() => validarAlta({ title: 'T', artist: 'A' }, undefined), /Subí una foto/)
    assert.throws(() => validarAlta({ title: 'T', artist: 'A', artistAccount: '0.1.5' }, FOTO), /formato 0\.0\.12345/)
  })

  test('la metadata HIP-412 usa la URL pública y apunta al contrato', () => {
    const alta = validarAlta({ title: 'T', artist: 'A', description: 'd'.repeat(600) }, FOTO)
    const meta = metadataHip412(alta, { tipo: 'image/jpeg', sha256: 'abc', contractId: '0.0.9', urlPublica: 'https://h.app', imagenUri: '/media/1.jpg' })
    assert.equal(meta.image, 'https://h.app/media/1.jpg')
    assert.equal(meta.description.length, 500)
    assert.equal(meta.format, 'HIP412@2.0.0')
    assert.equal(meta.properties.provenanceContract, '0.0.9')
  })

  test('la ficha para el contrato guarda lo necesario para reconstruir la obra', () => {
    const alta = validarAlta({ title: 'T', artist: 'A', year: '2024', technique: 'Óleo', dimensions: '1 × 1 m', description: 'x' }, FOTO)
    assert.deepEqual(JSON.parse(fichaParaContrato(alta, '/media/ab12cd34.jpg')), {
      year: '2024', technique: 'Óleo', dimensions: '1 × 1 m', description: 'x', image: '/media/ab12cd34.jpg'
    })
  })

  test('rearma una obra desde la red; si el NFT quedó en tesorería pero se vendió, toma el comprador de la venta', () => {
    const historia = [{ data: { type: 'CERTIFICADO_EMITIDO', detail: '' } }, { data: { type: 'VENTA', detail: 'Venta primaria a 0.0.77 por USD 1.' } }]
    const obra = obraDesdeLaRed({
      tokenId: '0.0.20',
      contractId: '0.0.9',
      obra: { sha256: 'ab', titulo: 'T', artista: 'A', ficha: '{"year":"2024","image":"/media/ab12cd34.jpg"}', metadataUri: 'https://h.app/media/ab12cd34.json', fecha: '2026-01-01T00:00:00.000Z', vendida: true },
      token: { royalty: { pct: 10, collector: '0.0.5' } },
      duenio: '0.0.1000',
      historia,
      operadorId: '0.0.1000'
    })
    assert.equal(obra.id, 'ab12cd34')
    assert.equal(obra.owner, '0.0.77')
    assert.equal(obra.sold, true)
    assert.equal(obra.year, '2024')
    assert.equal(obra.imageUri, '/media/ab12cd34.jpg')
    assert.equal(obra.royaltyCollector, '0.0.5')
    assert.equal(obra.events, historia)
  })

  test('la vista pública arma los enlaces al token y al contrato', () => {
    const registro = { tokenId: '0.0.2', contractId: '0.0.1', createTx: '0.0.9@1.5', imageUri: '/media/x.jpg' }
    const vista = vistaPublica(registro, enlacesHashscan)
    assert.equal(vista.image, '/media/x.jpg')
    assert.equal(vista.royaltyFallback, false)
    assert.deepEqual(vista.links, {
      token: 'https://hashscan.io/testnet/token/0.0.2',
      contract: 'https://hashscan.io/testnet/contract/0.0.1',
      createTx: 'https://hashscan.io/testnet/transaction/0.0.9%401.5'
    })
    assert.deepEqual(vistaPublica(registro, sinEnlaces).links, { token: null, contract: null, createTx: null })
    assert.equal(vistaPublica({ ...registro, createTx: null }, enlacesHashscan).links.createTx, null)
  })
})

describe('procedencia', () => {
  test('solo cuatro tipos se cargan a mano', () => {
    assert.deepEqual(
      ['EXHIBICION', 'PRESTAMO', 'RESTAURACION', 'TASACION', 'VENTA', 'CERTIFICADO_EMITIDO', 'x'].filter(esEventoManual),
      ['EXHIBICION', 'PRESTAMO', 'RESTAURACION', 'TASACION']
    )
  })

  test('el evento manual recorta actor y detalle y completa la fecha', () => {
    const ev = eventoManual(obra, { type: 'PRESTAMO', actor: 'a'.repeat(130) }, '2026-01-01T00:00:00.000Z')
    assert.deepEqual(ev, {
      v: 1,
      type: 'PRESTAMO',
      tokenId: '0.0.20',
      serial: 1,
      actor: 'a'.repeat(120),
      detail: '',
      date: '2026-01-01T00:00:00.000Z'
    })
    assert.throws(() => eventoManual(obra, { type: 'VENTA' }), ErrorDeValidacion)
  })

  test('el evento de emisión lleva la huella SHA-256', () => {
    const ev = eventoDeEmision(obra, { artista: 'Ana', sha256: '0123456789abcdef9999', fecha: 'f' })
    assert.equal(ev.type, 'CERTIFICADO_EMITIDO')
    assert.equal(ev.detail, 'Obra registrada por su autor. Huella SHA-256 de la imagen: 0123456789abcdef…')
  })

  test('la venta avisa si el airdrop quedó pendiente', () => {
    const ev = eventoDeVenta(obra, {
      comprador: '0.0.8',
      precio: '100 HBAR',
      entrega: { transactionId: 't', pending: true },
      fecha: 'f'
    })
    assert.equal(ev.actor, 'Galería')
    assert.equal(ev.detail, 'Venta primaria a 0.0.8 por 100 HBAR. Pendiente de aceptación en la billetera del comprador.')
    assert.equal(ev.transferTx, 't')
  })

  test('valida y limpia la cuenta del comprador', () => {
    assert.equal(cuentaDelComprador(' 0.0.123 '), '0.0.123')
    assert.throws(() => cuentaDelComprador('0.0.1a'), ErrorDeValidacion)
  })

  test('la marca de consenso tiene nueve decimales', () => {
    assert.equal(marcaDeConsenso(1_700_000_000_000), '1700000000.000000000')
    assert.match(marcaDeConsenso(), /^\d{10}\.\d{9}$/)
  })
})
