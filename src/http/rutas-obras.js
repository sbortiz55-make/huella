import { Router } from 'express'
import multer from 'multer'
import { accion, soloGaleria } from './respuestas.js'

const MAX_FOTO = 8 * 1024 * 1024

/** /api/works: alta de certificados, ficha pública, eventos de procedencia y venta primaria. */
export function rutasDeObras({ certificacion, claveGaleria }) {
  const r = Router()
  const galeria = soloGaleria(claveGaleria)
  const foto = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FOTO } }).single('image')

  r.get('/', (_req, res) => {
    res.json(certificacion.listar())
  })

  r.post(
    '/',
    galeria,
    foto,
    accion('Hedera rechazó la operación', async (req, res) => {
      const obra = await certificacion.emitir(req.body, req.file)
      res.json({ ok: true, work: certificacion.publica(obra) })
    })
  )

  r.get(
    '/:tokenId',
    accion('No se pudo leer la obra', async (req, res) => {
      res.json(await certificacion.ficha(req.params.tokenId))
    })
  )

  r.post(
    '/:tokenId/events',
    galeria,
    accion('No se pudo registrar el evento', async (req, res) => {
      const event = await certificacion.registrarEvento(req.params.tokenId, req.body)
      res.json({ ok: true, event })
    })
  )

  r.post(
    '/:tokenId/sell',
    galeria,
    accion('No se pudo transferir el certificado', async (req, res) => {
      const venta = await certificacion.venderPorPrimeraVez(req.params.tokenId, req.body)
      res.json({ ok: true, ...venta })
    })
  )

  return r
}
