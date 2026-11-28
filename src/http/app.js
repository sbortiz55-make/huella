import path from 'node:path'
import express from 'express'
import QRCode from 'qrcode'
import { rutasDeObras } from './rutas-obras.js'

const COLOR_QR = { dark: '#1A2125', light: '#0000' }

/**
 * Arma la aplicación Express a partir de sus dependencias (sin escuchar ningún puerto).
 * @param {{ config: ReturnType<import('../config.js').leerConfig>, certificacion: import('../servicios/certificacion.js').Certificacion, carpetaMedios: string, carpetaCatalogo?: string }} deps
 */
export function crearApp({ config, certificacion, carpetaMedios, carpetaCatalogo }) {
  const { red } = certificacion
  const app = express()

  app.use(express.json())
  app.use('/media', express.static(carpetaMedios))
  // Si el disco del servidor se borró (Render gratis), las obras de demo se sirven desde el catálogo del repo.
  if (carpetaCatalogo) app.use('/media', express.static(carpetaCatalogo))
  // /producto es una página y también una carpeta (public/producto/): sin esta ruta, el estático redirige a /producto/ y da 404.
  app.get('/producto', (_req, res) => res.sendFile(path.resolve('public', 'producto.html')))
  app.use(express.static(path.resolve('public'), { extensions: ['html'] }))

  app.get('/api/config', (_req, res) => {
    res.json({
      mode: red.modo,
      network: config.enTestnet ? 'Hedera Testnet' : 'Simulación local',
      operatorId: red.operadorId,
      contractId: red.contractId,
      contractLink: red.enlaces.contract(red.contractId),
      protected: Boolean(config.claveGaleria),
      operatorLink: red.enlaces.account(red.operadorId)
    })
  })

  // El QR va pegado al dorso de la obra física y abre su ficha de verificación.
  app.get('/api/qr/:tokenId.svg', async (req, res) => {
    const destino = `${config.urlPublica}/obra?id=${encodeURIComponent(req.params.tokenId)}`
    res.type('image/svg+xml').send(await QRCode.toString(destino, { type: 'svg', margin: 1, color: COLOR_QR }))
  })

  app.use('/api/works', rutasDeObras({ certificacion, claveGaleria: config.claveGaleria }))

  return app
}
