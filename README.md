# Huella

**Certificados de autenticidad y procedencia para obras de arte físicas, sobre Hedera.**

Cada obra recibe un NFT único con la huella digital (SHA-256) de su imagen y la regalía del artista grabada en el token. Su historia (exhibiciones, préstamos, restauraciones, tasaciones y la venta) queda escrita en el smart contract **Registro de Huellas**, con reglas que nadie puede saltear, ni siquiera la plataforma. Cualquiera la verifica escaneando el QR pegado en el dorso.

- **Demo en vivo (Hedera Testnet):** https://huella-qjyi.onrender.com
- **Obra de ejemplo** (exhibición, tasación y venta): https://huella-qjyi.onrender.com/obra?id=0.0.11652605
- **Contrato Registro de Huellas en HashScan:** https://hashscan.io/testnet/contract/0.0.11652149
- **Validación del problema:** [docs/VALIDACION.md](docs/VALIDACION.md)

> Las obras y los artistas de la demo son ficticios: los creamos para mostrar el flujo completo en Testnet. Las ventas van a una cuenta de coleccionista de demostración (`0.0.11652569`) y las regalías a una cuenta de artista de demostración (`0.0.11652570`), las dos del equipo. La primera visita puede tardar unos 50 segundos (el plan gratuito de Render se duerme sin visitas).

Proyecto para el **VÉRTICE Hackathon, Track Hedera** (Mendoza, 2026).

| Integrante | Rol |
| --- | --- |
| **Sofia Ortiz** | Artista y producto: cómo se certifica una obra y cómo la verifica quien la compra. |
| **Augusto Gomez Nannei** | Negocio y ventas: precios, modelo y la venta a galerías. |

## El problema

1. **La procedencia es un papel.** Los certificados se pierden, se falsifican o dependen de la palabra de un intermediario.
2. **La reventa no le paga al artista.** Argentina no reconoce el derecho de participación: el proyecto de 2015 tuvo media sanción y perdió estado parlamentario en 2018, y el de 2019 tampoco se aprobó ([tesis de la Universidad de San Andrés, 2020](https://repositorio.udesa.edu.ar/jspui/bitstream/10908/18351/1/%5bP%5d%5bW%5d%20M.%20Der.%20Rodriguez%20Fudickar%2c%20Alejandro.pdf); [La Nación, 2019](https://www.lanacion.com.ar/cultura/subastas-ojo-tormenta-proyecto-pide-artista-cobre-nid2306328)). Más de 100 países sí lo reconocen ([CISAC, 2026](https://www.cisac.org/sites/main/files/files/2026-03/ES%20Artist%27s%20Resale%20Right%20%28ARR%29-%20%20Web%20-%20%20High%20Res.pdf)).
3. **Lo que existe es caro y ajeno.** Verisart y Artory apuntan al mercado de alto valor de EE.UU. y Europa, en inglés.

## Validación del problema

Todavía no hicimos entrevistas: validamos el problema con fuentes públicas verificables. Detalle y enlaces en [docs/VALIDACION.md](docs/VALIDACION.md).

| Hallazgo | Fuente |
| --- | --- |
| Interpol incautó 240 obras falsas en Argentina, entre ellas un falso Antonio Berni. | [ArtDaily / AFP, 2016](https://artdaily.com/news/86854/Gallery-of-fake-paintings-seized-in-a-raid-organized-by-Interpol-opens-in-Argentina) |
| Un certificado de un tercero, sin peritaje, "sólo tiene el valor legal de una opinión". | [Ámbito, 2016](https://www.ambito.com/como-evitar-la-compra-arte-falso-n3954170) |
| El 62 % de quienes compran arte online teme comprar una falsificación. | [Hiscox Online Art Trade Report 2019](https://www.hiscox.co.uk/sites/uk/files/documents/2019-04/hiscox-online-art-trade-report--2019.pdf) |
| Más de 100 países pagan al artista una regalía en la reventa; Argentina no. | [CISAC, 2026](https://www.cisac.org/sites/main/files/files/2026-03/ES%20Artist%27s%20Resale%20Right%20%28ARR%29-%20%20Web%20-%20%20High%20Res.pdf) |

## Evidencia de mercado

| Dato | Fuente |
| --- | --- |
| Ventas globales de arte: USD 59.600 millones en 2025, +4 % | [The Art Newspaper sobre el informe Art Basel y UBS 2026](https://www.theartnewspaper.com/2026/03/12/art-basel-ubs-art-market-report-2025-four-percent-growth) |
| Obras de menos de USD 50.000: el segmento más grande en subastas, +8 % en 2024 aunque el total cayó 12 % | [Art Basel y UBS, informe 2025](https://www.artbasel.com/stories/the-art-basel-and-ubs-global-art-market-report-2025?lang=en) |
| Argentina: más de 300 galerías y unos 10.000 artistas activos (estimación de la asociación de galerías, 2014) | [Revista Mercado](https://mercado.com.ar/negocios/opaco-mercado-del-arte-en-argentina) |

Próximo paso: validar el precio de USD 12 por obra con galerías de Mendoza durante el piloto.

## La solución

| Actor | Qué hace en Huella |
| --- | --- |
| Artista o galería | Certifica la obra en dos minutos: foto, ficha y porcentaje de regalía. |
| Galería, museo o taller habilitado | Suma exhibiciones, préstamos, restauraciones y tasaciones. Registra la venta primaria. |
| Coleccionista o comprador | Escanea el QR y ve el dueño actual y la historia completa, leídos de la red. |

### El producto terminado, en 3D

[`/producto`](public/producto.html) es un recorrido 3D interactivo de Huella en uso: la etiqueta en el dorso de la obra (QR y chip NFC con el token, la serie y la huella SHA-256) y el celular que la verifica en Hedera. Se navega con las flechas o con "Recorrido"; `?auto` arranca solo, `?limpio` oculta los controles y `?paso=N` abre un paso.

## Por qué blockchain y por qué Hedera

- **Nadie puede reescribir la historia de una obra, ni siquiera nosotros.** Las reglas están en el contrato: solo galerías habilitadas escriben, una obra se registra una vez, la historia no se edita ni se borra y la venta primaria se asienta una sola vez.
- **El certificado sobrevive a la empresa.** El NFT está en la billetera del coleccionista y la historia en un contrato público. Si Huella cerrara, todo sigue verificable en HashScan.
- **La regalía está dentro del token.** Cuando una reventa se paga en Hedera en la misma transacción que el NFT, la red le transfiere al artista su porcentaje. La venta primaria desde la tesorería no paga regalía; las reventas sí.
- **Costos fijos y bajos.** Crear el certificado cuesta unos USD 2 y sumar un evento a la historia, entre 1 y 4 centavos (medido en Testnet). Eso lo hace viable para obras de USD 500 y no solo para obras millonarias.

## Uso de Hedera

| Servicio | Uso | Dónde |
| --- | --- | --- |
| **Hedera SDK** (`@hiero-ledger/sdk`) | Todas las transacciones y consultas | `src/red/red-hedera.js` |
| **Hedera Token Service** | NFT único por obra (supply finito = 1), metadata HIP-412 | `crearTokenObra`, `acunar` |
| **HTS Custom Royalty Fee** | Regalía del artista grabada en el token | `crearTokenObra` |
| **HTS Airdrop (HIP-904)** | Entrega del certificado al coleccionista | `entregar` |
| **Smart Contract** (Solidity) | `RegistroDeHuellas`: huella SHA-256, ficha e historia de cada obra, con galerías habilitadas | `contratos/RegistroDeHuellas.sol` |
| **JSON-RPC de Hedera** | La ficha pública lee la historia directo del contrato (`eth_call`) | `src/red/red-hedera.js` |

Si el índice local se pierde (por ejemplo, en un reinicio del servidor), Huella reconstruye el catálogo completo leyendo el contrato al arrancar.

## Stack tecnológico

| Capa | Tecnología |
| --- | --- |
| Red | Hedera Testnet, con el SDK oficial (`@hiero-ledger/sdk`) |
| Certificado | Token Service: NFT único por obra, regalía nativa y entrega por airdrop |
| Procedencia | Smart contract en Solidity, leído por JSON-RPC con `ethers` |
| Backend | Node.js 20 y Express |
| Frontend | HTML, CSS y JavaScript; recorrido 3D del producto con three.js |
| Despliegue y calidad | Render y GitHub; 55 pruebas automáticas con `node:test`, incluida una EVM local |

## Arquitectura

```mermaid
flowchart LR
  A[Artista / Galería] --> FE[Frontend HTML]
  C[Coleccionista escanea el QR] --> FE
  FE --> BE[Backend Node + Express]
  BE -->|SDK| HTS[HTS: NFT + regalía + airdrop]
  BE -->|SDK| SC[Smart contract Registro de Huellas]
  BE -->|JSON-RPC| SC
  BE --> CAT[Imágenes: disco + catálogo del repo]
```

```
src/
  config.js            variables de entorno
  iniciar.js           arma todo y sincroniza con el contrato
  http/                Express: rutas y respuestas
  servicios/           casos de uso (certificar, eventos, venta, sincronizar)
  dominio/             reglas puras: validación, metadata, eventos
  red/                 RedHedera (Testnet) y RedSimulada (sin red)
  registro/            índice local en data/db.json
  almacen/             imágenes y metadata en disco
contratos/             RegistroDeHuellas.sol y su ABI/bytecode compilado
catalogo/              fotos de las obras de demo (sobreviven a los reinicios)
scripts/               compilar y publicar el contrato, guardar el catálogo
test/                  pruebas con node:test (incluye una EVM local)
```

## Cómo correrlo

Requisitos: Node 20 o superior.

```bash
npm install
npm start        # http://localhost:3000, en modo simulado
npm test         # 55 pruebas automáticas, sin red (incluye el contrato en una EVM local)
```

Sin credenciales, la app arranca en **modo simulado**: imita el token y las reglas del contrato y nada sale a la red. La barra superior muestra en qué red está.

### Probar la demo publicada

1. Abrí https://huella-qjyi.onrender.com: la sala muestra las 5 obras certificadas.
2. Entrá a una obra, por ejemplo [Cordillera, último sol](https://huella-qjyi.onrender.com/obra?id=0.0.11652605): dice **"Verificado en Hedera"** y muestra el dueño, la regalía y la historia, leídos en ese momento del token y del contrato.
3. Seguí los enlaces del token y del contrato para verlos en HashScan, o escaneá el QR de la ficha con el celular.
4. Certificar obras y sumar eventos queda reservado a la galería (pide la clave de `ADMIN_PASSWORD`); para probarlo sin clave, corré Huella en tu compu en modo simulado.

### En Hedera Testnet

1. Creá una cuenta en [portal.hedera.com](https://portal.hedera.com) (Testnet). El portal entrega el Account ID, la clave privada DER y HBAR de prueba. **Usá solo una cuenta de prueba y nunca subas la clave al repo.**
2. Copiá `.env.sample` a `.env` y completá `OPERATOR_ID`, `OPERATOR_KEY`, `ADMIN_PASSWORD` y `PUBLIC_URL`.
3. Publicá el contrato (una sola vez). El script agrega `CONTRACT_ID` al `.env`:
   ```bash
   npm run desplegar-contrato
   ```
4. `npm start`.

Para cambiar el contrato: editá `contratos/RegistroDeHuellas.sol` y corré `npm run compilar`.

### Desplegar (Render)

- Build: `npm install`. Start: `npm start`.
- Variables: `OPERATOR_ID`, `OPERATOR_KEY`, `CONTRACT_ID`, `ADMIN_PASSWORD` y `PUBLIC_URL` con la URL del deploy (los QR y la metadata apuntan ahí).
- En el plan gratis el disco se borra al reiniciar. Las obras se recuperan del contrato y las fotos de demo se sirven desde `catalogo/`. Después de certificar las obras de demo, corré `npm run guardar-catalogo` y subí la carpeta.

## Modelo de negocio

| Quién paga | Precio | Detalle |
| --- | --- | --- |
| Galerías | USD 49 por mes | Plataforma, inventario, eventos y ventas sin límite |
| Cada certificado de galería | USD 12 por obra | Incluye etiqueta física con QR y chip NFC para el dorso |
| Artistas independientes | USD 9 por obra | Sin suscripción |

Costo por certificado: unos USD 3 (USD 2 de red medidos en Testnet, que bajan a centavos en Mainnet con una colección por artista, más USD 1 de etiqueta). Margen por certificado: 75 %. A futuro, fuera de estos números: comisión en reventas y API para aseguradoras y casas de subastas. Precios propuestos, a validar en el piloto.

**Cómo lo vendemos:** puerta a puerta con galerías de Mendoza y un piloto gratis de 3 meses; la galería trae a sus artistas; ferias y muestras con QR que el público escanea; después Córdoba, Buenos Aires y la API.

## Roadmap

1. **Galerías piloto:** 5 galerías de Mendoza que certifiquen su inventario durante 3 meses, para validar el precio.
2. **Mainnet más barata:** una colección por artista, que baja el costo por obra de USD 2 a unos centavos.
3. **Firma institucional:** cada galería firma sus eventos con su propia billetera, vía WalletConnect.
4. **Equipo y capital:** dos personas a medio tiempo y USD 15.000 hasta ser rentables.

## Inversión e hitos

Pedimos **USD 15.000**: puesta en marcha 2.500, operación hasta el equilibrio 8.700 y reserva 3.800.

| Mes | Galerías pagando | Ingresos por mes (USD) | Resultado del mes (USD) |
| --- | --- | --- | --- |
| 6 | 15 | 2.085 | −1.175 |
| 9 | 28 | 3.928 | +344 (equilibrio) |
| 12 | 40 | 5.650 | +1.760 |
| 15 | 52 | 7.372 | +3.176 (inversión recuperada) |
| 24 | 88 | 12.538 | +7.424 (59 % de margen) |

Supuestos: meses 1 a 3, piloto gratis con 5 galerías y USD 900 de costos por mes; desde el mes 4, dos sueldos de USD 1.000 a medio tiempo más USD 900 de operación; 6 obras certificadas por galería por mes; los artistas independientes suman 10 obras más cada mes; USD 3 de costo por certificado. En el mes 6 se pasa a Mainnet con una colección por artista y cada galería empieza a firmar con su billetera (WalletConnect).

## Licencia

MIT
