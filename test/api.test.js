// Pruebas de caja negra de la API: describen el comportamiento que usa el frontend.
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, describe, test } from 'node:test'
import { formularioObra, levantar, PNG } from './helpers/servidor.js'

const OPERADOR = '0.0.1000'
const json = (r) => r.json()

describe('API en modo simulado', () => {
  let srv
  let obra

  before(async () => {
    srv = await levantar()
  })
  after(() => srv?.cerrar())

  const post = (p, body) =>
    fetch(srv.url(p), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

  test('GET /api/config describe el modo simulado', async () => {
    const r = await fetch(srv.url('/api/config'))
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), {
      mode: 'simulado',
      network: 'Simulación local',
      operatorId: OPERADOR,
      contractId: '0.0.1001',
      contractLink: null,
      protected: false,
      operatorLink: null
    })
  })

  test('GET /api/works arranca vacío', async () => {
    assert.deepEqual(await fetch(srv.url('/api/works')).then(json), [])
  })

  test('POST /api/works rechaza datos incompletos o inválidos', async () => {
    const casos = [
      [formularioObra({ title: '  ' }), 'Falta el título o el nombre del artista'],
      [formularioObra({ artist: '' }), 'Falta el título o el nombre del artista'],
      [formularioObra({}, { imagen: null }), 'Subí una foto de la obra'],
      [formularioObra({ artistAccount: '0.0.abc' }), 'La cuenta del artista debe tener el formato 0.0.12345']
    ]
    for (const [body, error] of casos) {
      const r = await fetch(srv.url('/api/works'), { method: 'POST', body })
      assert.equal(r.status, 400)
      assert.deepEqual(await r.json(), { error })
    }
    assert.deepEqual(await fetch(srv.url('/api/works')).then(json), [], 'no debe crear nada')
  })

  test('POST /api/works emite el certificado completo', async () => {
    const body = formularioObra({
      year: '2024',
      technique: 'Óleo sobre lino',
      dimensions: '120 × 120 cm',
      description: 'Viento zonda en el piedemonte.',
      royaltyPct: '80',
      artistAccount: ' 0.0.4242 '
    })
    const r = await fetch(srv.url('/api/works'), { method: 'POST', body })
    assert.equal(r.status, 200)
    const res = await r.json()
    assert.equal(res.ok, true)
    obra = res.work

    const sha = crypto.createHash('sha256').update(PNG).digest('hex')
    assert.equal(obra.contractId, '0.0.1001')
    assert.equal(obra.tokenId, '0.0.5001')
    assert.equal(obra.serial, 1)
    assert.equal(obra.title, 'Zonda, agosto')
    assert.equal(obra.artist, 'Paula Raffo')
    assert.equal(obra.year, '2024')
    assert.equal(obra.technique, 'Óleo sobre lino')
    assert.equal(obra.dimensions, '120 × 120 cm')
    assert.equal(obra.description, 'Viento zonda en el piedemonte.')
    assert.equal(obra.royaltyPct, 50, 'la regalía se limita a 50 %')
    assert.equal(obra.royaltyCollector, '0.0.4242')
    assert.equal(obra.royaltyFallback, false)
    assert.equal(obra.imageHash, sha)
    assert.match(obra.image, /^\/media\/[0-9a-f]{8}\.png$/)
    const id = obra.image.slice(7, 15)
    assert.equal(obra.metadataUri, `${srv.base}/media/${id}.json`)
    assert.equal(obra.owner, OPERADOR)
    assert.ok(!Number.isNaN(Date.parse(obra.createdAt)))
    assert.deepEqual(obra.links, { token: null, contract: null, createTx: null })
    assert.deepEqual(Object.keys(obra).sort(), [
      'artist', 'contractId', 'createdAt', 'description', 'dimensions', 'image', 'imageHash', 'links', 'metadataUri', 'owner',
      'royaltyCollector', 'royaltyFallback', 'royaltyPct', 'serial', 'technique', 'title', 'tokenId', 'year'
    ])

    // La imagen y la metadata HIP-412 quedan servidas por la app.
    const img = await fetch(srv.url(obra.image))
    assert.equal(img.status, 200)
    assert.deepEqual(Buffer.from(await img.arrayBuffer()), PNG)
    const meta = await fetch(obra.metadataUri).then(json)
    assert.deepEqual(meta, {
      name: 'Zonda, agosto',
      creator: 'Paula Raffo',
      description: 'Viento zonda en el piedemonte.',
      image: `${srv.base}/media/${id}.png`,
      type: 'image/png',
      format: 'HIP412@2.0.0',
      properties: {
        year: '2024',
        technique: 'Óleo sobre lino',
        dimensions: '120 × 120 cm',
        sha256: sha,
        provenanceContract: '0.0.1001',
        royaltyPct: 50
      }
    })
  })

  test('sin cuenta del artista, recauda la operadora y la regalía por defecto es 10 %', async () => {
    const r = await fetch(srv.url('/api/works'), { method: 'POST', body: formularioObra({ title: 'Acequia' }) })
    const { work } = await r.json()
    assert.equal(work.royaltyPct, 10)
    assert.equal(work.royaltyCollector, OPERADOR)
    assert.equal(work.tokenId, '0.0.5002')
    const meta = await fetch(work.metadataUri).then(json)
    assert.deepEqual(meta.properties, {
      year: null, technique: null, dimensions: null, sha256: work.imageHash, provenanceContract: '0.0.1001', royaltyPct: 10
    })
    assert.equal(meta.description, '')
  })

  test('la regalía negativa se lleva a 0', async () => {
    const r = await fetch(srv.url('/api/works'), { method: 'POST', body: formularioObra({ title: 'Cero', royaltyPct: '-5' }) })
    assert.equal((await r.json()).work.royaltyPct, 0)
  })

  test('GET /api/works lista de la más nueva a la más vieja', async () => {
    const lista = await fetch(srv.url('/api/works')).then(json)
    assert.deepEqual(lista.map((w) => w.title), ['Cero', 'Acequia', 'Zonda, agosto'])
    assert.deepEqual(lista[2], obra)
  })

  test('GET /api/works/:id devuelve ficha, procedencia y datos de la red', async () => {
    const ficha = await fetch(srv.url(`/api/works/${obra.tokenId}`)).then(json)
    assert.deepEqual(ficha.work, obra)
    assert.equal(ficha.verifiedOnChain, false)
    assert.equal(ficha.treasury, OPERADOR)
    assert.deepEqual(ficha.chain, {
      name: 'Zonda, agosto — Paula Raffo',
      memo: 'HUELLA|registro:0.0.1001',
      treasury: OPERADOR,
      totalSupply: '1',
      royalty: { pct: 50, collector: '0.0.4242' }
    })
    assert.equal(ficha.events.length, 1)
    const [ev] = ficha.events
    assert.equal(ev.sequenceNumber, 1)
    assert.equal(ev.link, null)
    assert.match(ev.consensusTimestamp, /^\d+\.\d{9}$/)
    assert.equal(ev.data.v, 1)
    assert.equal(ev.data.type, 'CERTIFICADO_EMITIDO')
    assert.equal(ev.data.tokenId, obra.tokenId)
    assert.equal(ev.data.serial, 1)
    assert.equal(ev.data.actor, 'Paula Raffo')
    assert.equal(ev.data.sha256, obra.imageHash)
    assert.equal(
      ev.data.detail,
      `Obra registrada por su autor. Huella SHA-256 de la imagen: ${obra.imageHash.slice(0, 16)}…`
    )
  })

  test('GET /api/works/:id de un token inexistente da 404', async () => {
    const r = await fetch(srv.url('/api/works/0.0.999'))
    assert.equal(r.status, 404)
    assert.deepEqual(await r.json(), { error: 'No hay ninguna obra con ese token' })
  })

  test('POST /api/works/:id/events valida el tipo de evento', async () => {
    for (const type of ['', 'OTRO', 'VENTA', 'CERTIFICADO_EMITIDO']) {
      const r = await post(`/api/works/${obra.tokenId}/events`, { type })
      assert.equal(r.status, 400)
      assert.deepEqual(await r.json(), { error: 'Tipo de evento no válido' })
    }
    const r = await post('/api/works/0.0.999/events', { type: 'EXHIBICION' })
    assert.equal(r.status, 404)
  })

  test('POST /api/works/:id/events suma un evento a la procedencia', async () => {
    const r = await post(`/api/works/${obra.tokenId}/events`, {
      type: 'EXHIBICION',
      actor: 'M'.repeat(200),
      detail: 'D'.repeat(600),
      date: '2026-03-01'
    })
    assert.equal(r.status, 200)
    const res = await r.json()
    assert.equal(res.ok, true)
    assert.equal(res.event.sequenceNumber, 2)
    assert.match(res.event.transactionId, /^0\.0\.1000@\d+\.\d{9}$/)

    const ficha = await fetch(srv.url(`/api/works/${obra.tokenId}`)).then(json)
    assert.equal(ficha.events.length, 2)
    const { date, ...resto } = ficha.events[1].data
    assert.deepEqual(resto, {
      v: 1,
      type: 'EXHIBICION',
      tokenId: obra.tokenId,
      serial: 1,
      actor: 'M'.repeat(120),
      detail: 'D'.repeat(400)
    })
    assert.ok(!Number.isNaN(Date.parse(date)), 'la fecha es la del bloque')
    const archivo = JSON.parse(fs.readFileSync(path.join(srv.dir, 'data', 'db.json'), 'utf8'))
    assert.equal(archivo.works.find((w) => w.tokenId === obra.tokenId).events[1].data.date, '2026-03-01', 'la copia local guarda la fecha declarada')
  })

  test('POST /api/works/:id/sell valida la cuenta del comprador', async () => {
    for (const buyerAccount of [undefined, '', '1234', '0.0.']) {
      const r = await post(`/api/works/${obra.tokenId}/sell`, { buyerAccount })
      assert.equal(r.status, 400)
      assert.deepEqual(await r.json(), { error: 'La cuenta del comprador debe tener el formato 0.0.12345' })
    }
    const r = await post('/api/works/0.0.999/sell', { buyerAccount: '0.0.77' })
    assert.equal(r.status, 404)
  })

  test('POST /api/works/:id/sell transfiere el certificado una sola vez', async () => {
    const r = await post(`/api/works/${obra.tokenId}/sell`, { buyerAccount: ' 0.0.7777 ', price: '500 HBAR', seller: 'Galería Zonda' })
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), { ok: true, pending: false, transferLink: null })

    const ficha = await fetch(srv.url(`/api/works/${obra.tokenId}`)).then(json)
    assert.equal(ficha.work.owner, '0.0.7777')
    const venta = ficha.events.at(-1)
    assert.equal(venta.sequenceNumber, 3)
    assert.equal(venta.data.type, 'VENTA')
    assert.equal(venta.data.actor, 'Galería Zonda')
    assert.equal(venta.data.detail, 'Venta primaria a 0.0.7777 por 500 HBAR.')

    const otra = await post(`/api/works/${obra.tokenId}/sell`, { buyerAccount: '0.0.8888' })
    assert.equal(otra.status, 409)
    assert.match((await otra.json()).error, /^Esta obra ya fue vendida\./)
  })

  test('la venta sin precio ni vendedor usa los textos por defecto', async () => {
    const lista = await fetch(srv.url('/api/works')).then(json)
    const acequia = lista.find((w) => w.title === 'Acequia')
    await post(`/api/works/${acequia.tokenId}/sell`, { buyerAccount: '0.0.55' })
    const ficha = await fetch(srv.url(`/api/works/${acequia.tokenId}`)).then(json)
    assert.equal(ficha.events.at(-1).data.actor, 'Galería')
    assert.equal(ficha.events.at(-1).data.detail, 'Venta primaria a 0.0.55.')
  })

  test('GET /api/qr/:id.svg devuelve un QR en SVG', async () => {
    const r = await fetch(srv.url(`/api/qr/${obra.tokenId}.svg`))
    assert.equal(r.status, 200)
    assert.match(r.headers.get('content-type'), /^image\/svg\+xml/)
    const svg = await r.text()
    assert.match(svg, /^<svg[\s\S]*<\/svg>\s*$/)
    assert.match(svg, /#1A2125/i)
  })

  test('si la foto no está en el disco del servidor, la sirve desde el catálogo del repo', async () => {
    const enCatalogo = new URL('../catalogo/__prueba-catalogo__.jpg', import.meta.url)
    fs.writeFileSync(enCatalogo, 'foto de catálogo')
    try {
      const r = await fetch(srv.url('/media/__prueba-catalogo__.jpg'))
      assert.equal(r.status, 200)
      assert.equal(await r.text(), 'foto de catálogo')
    } finally {
      fs.rmSync(enCatalogo)
    }
    assert.equal((await fetch(srv.url('/media/no-existe.jpg'))).status, 404)
  })

  test('sirve las páginas del frontend', async () => {
    for (const p of ['/', '/obra', '/registrar', '/app.js', '/styles.css']) {
      assert.equal((await fetch(srv.url(p))).status, 200, p)
    }
  })

  test('persiste el índice en data/db.json y sobrevive a un reinicio', async () => {
    const archivo = JSON.parse(fs.readFileSync(path.join(srv.dir, 'data', 'db.json'), 'utf8'))
    assert.equal(archivo.works.length, 3)
    assert.equal(archivo.demoLedger.counter, 5003)
    const guardada = archivo.works.find((w) => w.tokenId === obra.tokenId)
    assert.equal(guardada.artistAccount, '0.0.4242')
    assert.equal(guardada.owner, '0.0.7777')
    assert.equal(guardada.events.length, 3)
    assert.equal(guardada.imageUri, obra.image)

    await srv.cerrar()
    srv = await levantar({ dir: srv.dir })
    const ficha = await fetch(srv.url(`/api/works/${obra.tokenId}`)).then(json)
    assert.equal(ficha.work.owner, '0.0.7777')
    assert.equal(ficha.events.length, 3)
    const nueva = await fetch(srv.url('/api/works'), { method: 'POST', body: formularioObra({ title: 'Después' }) }).then(json)
    assert.equal(nueva.work.tokenId, '0.0.5004', 'los IDs simulados siguen desde el contador guardado')
  })
})

describe('API con clave de galería', () => {
  let srv
  before(async () => {
    srv = await levantar({ env: { ADMIN_PASSWORD: 'secreta', PUBLIC_URL: 'https://huella.example' } })
  })
  after(() => srv?.cerrar())

  test('la configuración avisa que está protegida', async () => {
    assert.equal((await fetch(srv.url('/api/config')).then(json)).protected, true)
  })

  test('las escrituras sin la clave correcta dan 401', async () => {
    const intentos = [
      fetch(srv.url('/api/works'), { method: 'POST', body: formularioObra() }),
      fetch(srv.url('/api/works'), { method: 'POST', body: formularioObra(), headers: { 'x-admin-password': 'otra' } }),
      fetch(srv.url('/api/works/0.0.1/events'), { method: 'POST' }),
      fetch(srv.url('/api/works/0.0.1/sell'), { method: 'POST' })
    ]
    for (const r of await Promise.all(intentos)) {
      assert.equal(r.status, 401)
      assert.deepEqual(await r.json(), { error: 'Clave de galería incorrecta' })
    }
  })

  test('con la clave se puede emitir, y PUBLIC_URL se usa en la metadata', async () => {
    const r = await fetch(srv.url('/api/works'), {
      method: 'POST',
      body: formularioObra(),
      headers: { 'x-admin-password': 'secreta' }
    })
    assert.equal(r.status, 200)
    const { work } = await r.json()
    assert.match(work.metadataUri, /^https:\/\/huella\.example\/media\/[0-9a-f]{8}\.json$/)
    assert.equal(work.image.startsWith('/media/'), true)
  })

  test('la lectura no pide clave', async () => {
    assert.equal((await fetch(srv.url('/api/works'))).status, 200)
  })
})
