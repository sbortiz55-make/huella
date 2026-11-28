// Copia a catalogo/ la foto y la metadata de cada obra del índice local (data/db.json).
// El catálogo va en el repo: así un servidor con disco efímero (Render gratis) sigue
// mostrando las obras de demo después de reiniciar. Uso: npm run guardar-catalogo
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ORIGEN = path.join(RAIZ, 'data', 'uploads')
const DESTINO = path.join(RAIZ, 'catalogo')
const INDICE = path.join(RAIZ, 'data', 'db.json')

if (!fs.existsSync(INDICE)) {
  console.error('No hay data/db.json: todavía no se certificó ninguna obra en esta compu.')
  process.exit(1)
}

fs.mkdirSync(DESTINO, { recursive: true })
const { works } = JSON.parse(fs.readFileSync(INDICE, 'utf8'))
let copiados = 0
for (const obra of works) {
  const archivos = [path.basename(obra.imageUri || ''), path.basename(obra.metadataUri || '')].filter(Boolean)
  for (const nombre of archivos) {
    const desde = path.join(ORIGEN, nombre)
    if (!fs.existsSync(desde)) {
      console.warn(`Falta ${nombre} (${obra.title})`)
      continue
    }
    fs.copyFileSync(desde, path.join(DESTINO, nombre))
    copiados++
  }
}
console.log(`${copiados} archivos de ${works.length} obras copiados a catalogo/`)
