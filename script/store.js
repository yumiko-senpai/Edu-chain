import { ethers } from "ethers";
import { createHash } from "crypto";
import { readFileSync } from "fs";
import * as dotenv from "dotenv";
dotenv.config();

const ABI = [
  "function storeHash(bytes32 docHash) external",
];

function hashPDF(filePath) {
  const buffer = readFileSync(filePath);
  return "0x" + createHash("sha256").update(buffer).digest("hex");
}

async function store(filePath) {
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
  const signer = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
  const contract = new ethers.Contract(process.env.CONTRACT_ADDRESS, ABI, signer);

  const hash = hashPDF(filePath);
  console.log("Hash:", hash);

  const tx = await contract.storeHash(hash);
  console.log("Tx submitted:", tx.hash);

  await tx.wait();
  console.log("Stored on chain");
}

store(process.argv[2]); // node store.js ./mydoc.pdf