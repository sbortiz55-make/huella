import { ErrorDeValidacion } from '../dominio/obra.js'
import { ObraNoEncontrada, ObraYaVendida } from '../servicios/certificacion.js'

const ESTADOS = new Map([
  [ErrorDeValidacion, 400],
  [ObraNoEncontrada, 404],
  [ObraYaVendida, 409]
])

/**
 * Envuelve un handler async. Los errores de negocio salen con su código y su mensaje;
 * cualquier otro error viene de la red o del almacén y sale como 502 con el prefijo dado.
 */
export function accion(prefijoDeFalla, handler) {
  return async (req, res) => {
    try {
      await handler(req, res)
    } catch (error) {
      for (const [Tipo, estado] of ESTADOS) {
        if (error instanceof Tipo) return res.status(estado).json({ error: error.message })
      }
      console.error(error)
      res.status(502).json({ error: `${prefijoDeFalla}: ${error.message}` })
    }
  }
}

/** Si hay ADMIN_PASSWORD, las escrituras piden el encabezado x-admin-password. */
export function soloGaleria(clave) {
  return (req, res, next) => {
    if (clave && req.get('x-admin-password') !== clave) {
      return res.status(401).json({ error: 'Clave de galería incorrecta' })
    }
    next()
  }
}
