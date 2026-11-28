// Reglas de negocio de una obra certificada. Funciones puras: no tocan red, disco ni HTTP.

export const FORMATO_CUENTA = /^0\.0\.\d+$/
export const REGALIA = Object.freeze({ porDefecto: 10, minima: 0, maxima: 50 })

export class ErrorDeValidacion extends Error {}

const texto = (valor) => String(valor ?? '').trim()

/** Porcentaje de regalía acotado al rango permitido. Si no es un número, se usa el valor por defecto. */
export function normalizarRegalia(valor) {
  const pct = Number(valor || REGALIA.porDefecto)
  const numero = Number.isFinite(pct) ? pct : REGALIA.porDefecto
  return Math.min(Math.max(numero, REGALIA.minima), REGALIA.maxima)
}

/**
 * Valida el formulario de alta y devuelve los datos limpios.
 * @throws {ErrorDeValidacion}
 */
export function validarAlta(campos, archivo) {
  const titulo = texto(campos.title)
  const artista = texto(campos.artist)
  const cuentaArtista = texto(campos.artistAccount)
  if (!titulo || !artista) throw new ErrorDeValidacion('Falta el título o el nombre del artista')
  if (!archivo) throw new ErrorDeValidacion('Subí una foto de la obra')
  if (cuentaArtista && !FORMATO_CUENTA.test(cuentaArtista)) {
    throw new ErrorDeValidacion('La cuenta del artista debe tener el formato 0.0.12345')
  }
  return {
    titulo,
    artista,
    cuentaArtista: cuentaArtista || null,
    regaliaPct: normalizarRegalia(campos.royaltyPct),
    // La ficha guarda estos campos tal como llegan.
    anio: campos.year || '',
    tecnica: campos.technique || '',
    medidas: campos.dimensions || '',
    descripcion: campos.description || ''
  }
}

/** Metadata HIP-412 del certificado. */
export function metadataHip412(alta, { imagenUri, tipo, sha256, contractId, urlPublica }) {
  return {
    name: alta.titulo,
    creator: alta.artista,
    description: String(alta.descripcion).slice(0, 500),
    image: `${urlPublica}${imagenUri}`,
    type: tipo,
    format: 'HIP412@2.0.0',
    properties: {
      year: alta.anio || null,
      technique: alta.tecnica || null,
      dimensions: alta.medidas || null,
      sha256,
      provenanceContract: contractId,
      royaltyPct: alta.regaliaPct
    }
  }
}

/** Datos de la ficha que se guardan en el contrato, para poder reconstruir el índice desde la red. */
export function fichaParaContrato(alta, imagenUri) {
  return JSON.stringify({
    year: alta.anio,
    technique: alta.tecnica,
    dimensions: alta.medidas,
    description: String(alta.descripcion).slice(0, 500),
    image: imagenUri
  })
}

/** Registro que se guarda en el índice local (data/db.json). */
export function registroDeObra(alta, emision) {
  return {
    id: emision.id,
    tokenId: emision.tokenId,
    serial: emision.serial,
    contractId: emision.contractId,
    title: alta.titulo,
    artist: alta.artista,
    artistAccount: alta.cuentaArtista,
    year: alta.anio,
    technique: alta.tecnica,
    dimensions: alta.medidas,
    description: alta.descripcion,
    royaltyPct: alta.regaliaPct,
    royaltyCollector: emision.recaudador,
    royaltyFallback: emision.recaudadorDeRespaldo,
    imageHash: emision.sha256,
    imageUri: emision.imagenUri,
    metadataUri: emision.metadataUri,
    createTx: emision.transaccion,
    owner: emision.duenio,
    sold: false,
    createdAt: emision.fecha,
    events: []
  }
}

/**
 * Rearma el registro de una obra a partir de lo que guardan el contrato y el token.
 * Se usa al arrancar, cuando el índice local se perdió (por ejemplo, en un reinicio del servidor).
 */
export function obraDesdeLaRed({ tokenId, contractId, obra, token, duenio, historia, operadorId }) {
  let ficha = {}
  try {
    ficha = JSON.parse(obra.ficha || '{}')
  } catch {
    ficha = {}
  }
  const venta = historia.findLast((e) => e.data.type === 'VENTA')
  const compradorDeclarado = venta?.data.detail.match(/0\.0\.\d+/)?.[0] ?? null
  const enTesoreria = !duenio || duenio === operadorId
  return {
    id: obra.metadataUri.match(/([0-9a-f]{8})\.json$/)?.[1] ?? tokenId,
    tokenId,
    serial: 1,
    contractId,
    title: obra.titulo,
    artist: obra.artista,
    artistAccount: null,
    year: ficha.year || '',
    technique: ficha.technique || '',
    dimensions: ficha.dimensions || '',
    description: ficha.description || '',
    royaltyPct: token?.royalty?.pct ?? 0,
    royaltyCollector: token?.royalty?.collector ?? operadorId,
    royaltyFallback: false,
    imageHash: obra.sha256,
    imageUri: ficha.image || '',
    metadataUri: obra.metadataUri,
    createTx: null,
    owner: obra.vendida && enTesoreria ? compradorDeclarado ?? operadorId : duenio ?? operadorId,
    sold: obra.vendida,
    createdAt: obra.fecha,
    events: historia
  }
}

/** Lo que se muestra públicamente de una obra. */
export function vistaPublica(obra, enlaces) {
  return {
    tokenId: obra.tokenId,
    serial: obra.serial,
    contractId: obra.contractId,
    title: obra.title,
    artist: obra.artist,
    year: obra.year,
    technique: obra.technique,
    dimensions: obra.dimensions,
    description: obra.description,
    royaltyPct: obra.royaltyPct,
    royaltyCollector: obra.royaltyCollector,
    royaltyFallback: Boolean(obra.royaltyFallback),
    imageHash: obra.imageHash,
    image: obra.imageUri,
    metadataUri: obra.metadataUri,
    createdAt: obra.createdAt,
    owner: obra.owner,
    links: {
      token: enlaces.token(obra.tokenId),
      contract: enlaces.contract(obra.contractId),
      createTx: obra.createTx ? enlaces.tx(obra.createTx) : null
    }
  }
}
