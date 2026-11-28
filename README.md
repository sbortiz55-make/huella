# Huella

**Certificados de autenticidad y procedencia para obras de arte físicas, sobre Hedera.**

Cada obra recibe un NFT único con la huella digital (SHA-256) de su imagen y la regalía del artista grabada en el token. Su historia (exhibiciones, préstamos, restauraciones, tasaciones y la venta) queda escrita en el smart contract **Registro de Huellas**, con reglas que nadie puede saltear, ni siquiera la plataforma. Cualquiera la verifica escaneando el QR pegado en el dorso.

Proyecto para el **VÉRTICE Hackathon, Track Hedera** (Mendoza, 2026). Equipo: **Sofia Ortiz** y **Augusto Gomez Nannei**.

## El problema

1. **La procedencia es un papel.** Los certificados se pierden, se falsifican o dependen de la palabra de un intermediario.
2. **La reventa no le paga al artista.** En Argentina no hay ley de derecho de participación: los proyectos de 2013, 2015 y 2019 no se aprobaron ([Instituto Autor, 2019](https://institutoautor.org/argentina-se-tramita-en-el-senado-el-proyecto-de-ley-s-2974-19-que-incorpora-el-derecho-de-participacion-del-autor-de-obras-originales-respecto-a-las-reventas-posteriores/); [Diario Judicial, 2015](https://www.diariojudicial.com/news-72477-que-se-vengan-proyectos-de-todas-partes)).
3. **Lo que existe es caro y ajeno.** Verisart y Artory apuntan al mercado de alto valor de EE.UU. y Europa, en inglés.

## Evidencia de mercado

| Dato | Fuente |
| --- | --- |
| Ventas globales de arte: USD 59.600 millones en 2025, +4 % | [The Art Newspaper sobre el informe Art Basel y UBS 2026](https://www.theartnewspaper.com/2026/03/12/art-basel-ubs-art-market-report-2025-four-percent-growth) |
| Obras de menos de USD 50.000: el segmento más grande en subastas, +8 % en 2024 aunque el total cayó 12 % | [Art Basel y UBS, informe 2025](https://www.artbasel.com/stories/the-art-basel-and-ubs-global-art-market-report-2025?lang=en) |
| Argentina: más de 300 galerías y unos 10.000 artistas activos (estimación de la asociación de galerías, 2014) | [Revista Mercado](https://mercado.com.ar/negocios/opaco-mercado-del-arte-en-argentina) |
| Validación con galerías y artistas de Mendoza | [Completar con las entrevistas] |

## La solución

| Actor | Qué hace en Huella |
| --- | --- |
| Artista o galería | Certifica la obra en dos minutos: foto, ficha y porcentaje de regalía. |
| Galería, museo o taller habilitado | Suma exhibiciones, préstamos, restauraciones y tasaciones. Registra la venta primaria. |
| Coleccionista o comprador | Escanea el QR y ve el dueño actual y la historia completa, leídos de la red. |

## Por qué blockchain y por qué Hedera

- **Nadie puede reescribir la historia de una obra, ni siquiera nosotros.** Las reglas están en el contrato: solo galerías habilitadas escriben, una obra se registra una vez, la historia no se edita ni se borra y la venta primaria se asienta una sola vez.
- **El certificado sobrevive a la empresa.** El NFT está en la billetera del coleccionista y la historia en un contrato público. Si Huella cerrara, todo sigue verificable en HashScan.
- **La regalía está dentro del token.** Cuando una reventa se paga en Hedera en la misma transacción que el NFT, la red le transfiere al artista su porcentaje. La venta primaria desde la tesorería no paga regalía; las reventas sí.
- **Costos fijos y bajos.** Crear el certificado cuesta unos USD 2 (medido en Testnet), lo que lo hace viable para obras de USD 500 y no solo para obras millonarias.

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
npm test         # pruebas automáticas, sin red
```

Sin credenciales, la app arranca en **modo simulado**: imita el token y las reglas del contrato y nada sale a la red. La barra superior muestra en qué red está.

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
| Galerías | USD 49 por mes | 10 certificados incluidos; eventos y ventas sin límite |
| Artistas independientes | USD 5 por obra | Después de 3 certificados gratis |
| Reventas | 1–2 % | Comisión opcional en ventas registradas por la plataforma |
| Aseguradoras y casas de subastas | API | Consulta de procedencia |

Costo en Hedera medido en Testnet: unos USD 2 por certificado (casi todo es la creación del token). Precios propuestos, a validar en el piloto.

**Cómo lo vendemos:** puerta a puerta con galerías de Mendoza y un piloto gratis de 3 meses; la galería trae a sus artistas; ferias y muestras con QR que el público escanea; después Córdoba, Buenos Aires y la API.

## Inversión e hitos

USD 30.000 para el primer año: desarrollo 18.000, ventas y pilotos 6.000, legal y contable 2.500, red Hedera y servidores 2.000, reserva 1.500.

| Plazo | Hito |
| --- | --- |
| Mes 3 | 5 galerías piloto en Mendoza, 100 obras certificadas |
| Mes 6 | Mainnet con una colección por artista (el costo por obra baja de USD 2 a centavos); firma de eventos con la billetera de cada galería (WalletConnect); 15 galerías pagando |
| Mes 12 | 40 galerías y 300 artistas; Córdoba y Buenos Aires |
| Mes 24 | 100 galerías: unos USD 5.900 por mes; la inversión se recupera en el segundo año |

Estimaciones propias, a validar en el piloto.

## Licencia

MIT
