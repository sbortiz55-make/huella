import fs from 'node:fs'
import path from 'node:path'

/**
 * Índice local de obras certificadas. Es un caché de lectura rápida: el dueño real
 * y la historia de cada obra se consultan en Hedera.
 *
 * Formato del archivo: { works: Obra[], demoLedger?: estado de la red simulada }
 */
export class RegistroArchivo {
  #archivo
  #estado = null

  constructor(carpeta) {
    const raiz = path.resolve(carpeta)
    this.#archivo = path.join(raiz, 'db.json')
    this.carpetaMedios = path.join(raiz, 'uploads')
    fs.mkdirSync(this.carpetaMedios, { recursive: true })
  }

  /** Estado completo, cargado una sola vez desde disco. */
  get estado() {
    if (this.#estado === null) {
      this.#estado = fs.existsSync(this.#archivo)
        ? JSON.parse(fs.readFileSync(this.#archivo, 'utf8'))
        : { works: [] }
    }
    return this.#estado
  }

  get obras() {
    return this.estado.works
  }

  buscar(tokenId) {
    return this.obras.find((obra) => obra.tokenId === tokenId) ?? null
  }

  agregar(obra) {
    this.obras.push(obra)
    this.guardar()
  }

  guardar() {
    fs.writeFileSync(this.#archivo, JSON.stringify(this.estado, null, 2))
  }
}
