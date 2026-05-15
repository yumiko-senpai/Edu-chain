import { ethers } from "ethers";
import { createHash } from "crypto";
import { readFileSync } from "fs";
import * as dotenv from "dotenv";
dotenv.config();

const ABI = [
  "function verifyHash(bytes32 docHash) external view returns (bool, address, uint256)"
];

function hashPDF(filePath) {
  const buffer = readFileSync(filePath);
  return "0x" + createHash("sha256").update(buffer).digest("hex");
}

async function verify(filePath) {
  // Read-only provider — no wallet needed
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
  const contract = new ethers.Contract(process.env.CONTRACT_ADDRESS, ABI, provider);

  const hash = hashPDF(filePath);
  console.log("Hash:", hash);

  const [exists, submitter, timestamp] = await contract.verifyHash(hash);

  if (exists) {
    console.log("  Document is authentic");
    console.log("  Registered by:", submitter);
    console.log("  Registered on:", new Date(Number(timestamp) * 1000).toLocaleString());
  } else {
    console.log("Document not found — it may have been modified or never registered");
  }
}

verify(process.argv[2]); // node verify.js ./mydoc.pdf