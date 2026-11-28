import fs from 'node:fs/promises'
import path from 'node:path'

/** Guarda imagen y metadata en el disco del servidor; se sirven bajo /media. */
export class AlmacenLocal {
  usaIpfs = false
  #carpeta
  #urlPublica

  constructor(carpeta, urlPublica) {
    this.#carpeta = carpeta
    this.#urlPublica = urlPublica.replace(/\/$/, '')
  }

  async guardarImagen(bytes, nombre) {
    await fs.writeFile(path.join(this.#carpeta, nombre), bytes)
    const ruta = `/media/${nombre}`
    return { uri: ruta, httpUrl: ruta }
  }

  async guardarMetadata(metadata, id) {
    await fs.writeFile(path.join(this.#carpeta, `${id}.json`), JSON.stringify(metadata, null, 2))
    return `${this.#urlPublica}/media/${id}.json`
  }
}
