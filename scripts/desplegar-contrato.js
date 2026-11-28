// Publica el contrato RegistroDeHuellas en Hedera Testnet con la cuenta del .env
// y agrega CONTRACT_ID al .env. Uso: npm run desplegar-contrato
import 'dotenv/config'
import fs from 'node:fs'
import { AccountId, Client, ContractCreateFlow, Hbar, PrivateKey } from '@hiero-ledger/sdk'
import { artefacto } from '../src/red/contrato.js'

const { OPERATOR_ID, OPERATOR_KEY, CONTRACT_ID } = process.env
if (!OPERATOR_ID || !OPERATOR_KEY) {
  console.error('Faltan OPERATOR_ID y OPERATOR_KEY en .env')
  process.exit(1)
}
if (CONTRACT_ID) {
  console.error(`Ya hay un contrato configurado (CONTRACT_ID=${CONTRACT_ID}). Borralo del .env si querés publicar otro.`)
  process.exit(1)
}

const cliente = Client.forTestnet().setOperator(AccountId.fromString(OPERATOR_ID), PrivateKey.fromString(OPERATOR_KEY))
// Subir el bytecode (FileAppend) supera la comisión máxima por defecto del SDK.
cliente.setDefaultMaxTransactionFee(new Hbar(20))
const tx = await new ContractCreateFlow().setBytecode(artefacto.bytecode).setGas(3_000_000).execute(cliente)
const { contractId } = await tx.getReceipt(cliente)
cliente.close()

fs.appendFileSync('.env', `\nCONTRACT_ID=${contractId}\n`)
console.log(`Registro de Huellas publicado: ${contractId}`)
console.log(`https://hashscan.io/testnet/contract/${contractId}`)
console.log('CONTRACT_ID agregado al .env')
