// Una EVM local en memoria para probar el contrato sin red (mismas reglas de Solidity que Hedera).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createEVM } from '@ethereumjs/evm'
import { createAddressFromString } from '@ethereumjs/util'
import { Interface } from 'ethers'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
export const artefacto = JSON.parse(fs.readFileSync(path.join(RAIZ, 'contratos', 'RegistroDeHuellas.json'), 'utf8'))
export const abi = new Interface(artefacto.abi)

export const cuenta = (n) => `0x${n.toString(16).padStart(40, '0')}`

export async function desplegar({ desde = cuenta(0x1001) } = {}) {
  const evm = await createEVM()
  let reloj = 1_700_000_000n
  const bloque = () => ({
    header: {
      timestamp: (reloj += 5n),
      number: 1n,
      coinbase: createAddressFromString(cuenta(0)),
      difficulty: 0n,
      prevRandao: new Uint8Array(32),
      gasLimit: 30_000_000n,
      baseFeePerGas: 0n,
      getBlobGasPrice: () => 0n
    }
  })
  const creado = await evm.runCall({
    caller: createAddressFromString(desde),
    data: Uint8Array.from(Buffer.from(artefacto.bytecode, 'hex')),
    gasLimit: 10_000_000n,
    block: bloque()
  })
  if (creado.execResult.exceptionError) throw new Error(`No se pudo desplegar: ${creado.execResult.exceptionError.error}`)
  const direccion = creado.createdAddress

  async function llamar(desdeCuenta, funcion, args = []) {
    const r = await evm.runCall({
      caller: createAddressFromString(desdeCuenta),
      to: direccion,
      data: Uint8Array.from(Buffer.from(abi.encodeFunctionData(funcion, args).slice(2), 'hex')),
      gasLimit: 10_000_000n,
      block: bloque()
    })
    const datos = '0x' + Buffer.from(r.execResult.returnValue).toString('hex')
    if (r.execResult.exceptionError) {
      const error = abi.parseError(datos)
      throw Object.assign(new Error(error?.name ?? r.execResult.exceptionError.error), { nombre: error?.name })
    }
    return { resultado: abi.decodeFunctionResult(funcion, datos), logs: r.execResult.logs ?? [], gas: r.execResult.executionGasUsed }
  }

  return {
    abi,
    direccion: direccion.toString(),
    enviar: (desdeCuenta, funcion, args) => llamar(desdeCuenta, funcion, args),
    leer: async (funcion, args) => (await llamar(desde, funcion, args)).resultado
  }
}
