// Levanta el servidor real de Huella como proceso aparte, en modo simulado,
// dentro de una carpeta temporal (ahí quedan data/db.json y data/uploads).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')

function puertoLibre() {
  return new Promise((resolve, reject) => {
    const s = net.createServer()
    s.unref()
    s.on('error', reject)
    s.listen(0, () => {
      const { port } = s.address()
      s.close(() => resolve(port))
    })
  })
}

// La app sirve public/ relativo a la carpeta de trabajo: se enlaza el de este repo.
export function carpetaTemporal() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huella-test-'))
  fs.symlinkSync(path.join(RAIZ, 'public'), path.join(dir, 'public'), 'junction')
  return dir
}

export async function levantar({ dir = carpetaTemporal(), env = {} } = {}) {
  const port = await puertoLibre()
  const entorno = { ...process.env, PORT: String(port), ...env }
  for (const k of ['OPERATOR_ID', 'OPERATOR_KEY', 'PINATA_JWT', 'PUBLIC_URL', 'ADMIN_PASSWORD']) {
    if (!(k in env)) delete entorno[k]
  }
  const proc = spawn(process.execPath, [path.join(RAIZ, 'server.js')], { cwd: dir, env: entorno })
  let salida = ''
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`El servidor no arrancó:\n${salida}`)), 60000)
    proc.stdout.on('data', (b) => {
      salida += b
      if (salida.includes('HUELLA en')) {
        clearTimeout(timer)
        resolve()
      }
    })
    proc.stderr.on('data', (b) => (salida += b))
    proc.on('exit', (code) => {
      clearTimeout(timer)
      reject(new Error(`El servidor terminó (código ${code}):\n${salida}`))
    })
  })
  const base = `http://localhost:${port}`
  return {
    base,
    dir,
    salida: () => salida,
    url: (p) => base + p,
    async cerrar() {
      if (proc.exitCode !== null) return
      await new Promise((resolve) => {
        proc.once('exit', resolve)
        proc.kill()
      })
    }
  }
}

// Bytes de una imagen PNG mínima (1×1). El servidor no la decodifica: solo calcula su SHA-256.
export const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
)

export function formularioObra(campos = {}, { imagen = PNG, nombre = 'obra.png' } = {}) {
  const f = new FormData()
  const base = { title: 'Zonda, agosto', artist: 'Paula Raffo', ...campos }
  for (const [k, v] of Object.entries(base)) if (v !== undefined) f.append(k, v)
  if (imagen) f.append('image', new Blob([imagen], { type: 'image/png' }), nombre)
  return f
}
