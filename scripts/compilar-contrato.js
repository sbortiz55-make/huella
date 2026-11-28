// Compila contratos/RegistroDeHuellas.sol y deja el ABI y el bytecode en contratos/RegistroDeHuellas.json.
// Uso: npm run compilar
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import solc from 'solc'

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'contratos')
const NOMBRE = 'RegistroDeHuellas'

const entrada = {
  language: 'Solidity',
  sources: { [`${NOMBRE}.sol`]: { content: fs.readFileSync(path.join(DIR, `${NOMBRE}.sol`), 'utf8') } },
  settings: {
    optimizer: { enabled: true, runs: 200 },
    evmVersion: 'paris',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } }
  }
}

const salida = JSON.parse(solc.compile(JSON.stringify(entrada)))
const errores = (salida.errors ?? []).filter((e) => e.severity === 'error')
for (const e of salida.errors ?? []) console.error(e.formattedMessage)
if (errores.length) process.exit(1)

const { abi, evm } = salida.contracts[`${NOMBRE}.sol`][NOMBRE]
const destino = path.join(DIR, `${NOMBRE}.json`)
fs.writeFileSync(destino, JSON.stringify({ compilador: solc.version(), abi, bytecode: evm.bytecode.object }, null, 2) + '\n')
console.log(`Compilado ${NOMBRE}: ${evm.bytecode.object.length / 2} bytes → ${path.relative(process.cwd(), destino)}`)
