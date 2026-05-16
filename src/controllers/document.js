import dotenv from "dotenv";
import { v4 as uuidv4 } from "uuid";
import { ethers } from "ethers";
import { createHash } from "crypto";
import { generatePDF } from "../utils/generatePDF.js";
import { parseCSV } from "../utils/parseCSV.js";

import {
  BlobServiceClient,
  StorageSharedKeyCredential,
  generateBlobSASQueryParameters,
  BlobSASPermissions,
} from "@azure/storage-blob";

dotenv.config();

const {
  RPC_URL,
  PRIVATE_KEY,
  CONTRACT_ADDRESS,
  AZURE_STORAGE_ACCOUNT_NAME,
  AZURE_STORAGE_ACCOUNT_KEY,
  AZURE_CONTAINER_NAME,
} = process.env;

const sharedKeyCredential = new StorageSharedKeyCredential(
  AZURE_STORAGE_ACCOUNT_NAME,
  AZURE_STORAGE_ACCOUNT_KEY
);

const blobServiceClient = new BlobServiceClient(
  `https://${AZURE_STORAGE_ACCOUNT_NAME}.blob.core.windows.net`,
  sharedKeyCredential
);

const containerClient = blobServiceClient.getContainerClient(AZURE_CONTAINER_NAME);

const MAX_SIZE = 50 * 1024 * 1024;

const ABI = [
  "function storeHash(bytes32 docHash) external",
  "function verifyHash(bytes32 docHash) view returns (bool, address, uint256)",
];

function getContract(withSigner = false) {
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  if (withSigner) {
    const signer = new ethers.Wallet(PRIVATE_KEY, provider);
    return {
      contract: new ethers.Contract(CONTRACT_ADDRESS, ABI, signer),
      signer,
    };
  }
  return {
    contract: new ethers.Contract(CONTRACT_ADDRESS, ABI, provider),
  };
}

function hashBuffer(buffer) {
  return "0x" + createHash("sha256").update(buffer).digest("hex");
}

export async function store(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "CSV is required" });
    }
    const students = parseCSV(req.file.buffer);

    const { contract, signer } = getContract(true);
    let nonce = await signer.getNonce();
    const results = [];

    for (const student of students) {
      try {
        const pdfBuffer = await generatePDF(student);

        const blobName = `${student.cid}-${student.name.replace(/\s+/g, "_")}.pdf`;
        const blobClient = containerClient.getBlockBlobClient(blobName);

        await blobClient.uploadData(pdfBuffer, {
          blobHTTPHeaders: { blobContentType: "application/pdf" },
        });

        const hash = hashBuffer(pdfBuffer);

        const [existsOnChain] = await contract.verifyHash(hash);
        if (existsOnChain) {
          results.push({
            blobName,
            fileURL: blobClient.url,
            message: "Already stored on blockchain",
          });
          continue; 
        }

        const tx = await contract.storeHash(hash, { nonce: nonce++ });
        await tx.wait();

        results.push({
          student: student.name,
          blobName,
          fileURL: blobClient.url,
          hash,
          txHash: tx.hash,
        });
      } catch (studentError) {
        results.push({
          student: student.name,
          error: studentError.message,
        });
      }
    }

    return res.json({ success: true, total: results.length, results });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function verify(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "PDF file is required" });
    }

    const pdfBuffer = req.file.buffer;
    const hash = hashBuffer(pdfBuffer);

    const { contract } = getContract(false);
    const [existsOnChain, submitter, timestamp] = await contract.verifyHash(hash);

    if (!existsOnChain) {
      return res.json({
        verified: false,
        message: "Document not found on blockchain — it may have been tampered with",
      });
    }

    return res.json({
      verified: true,
      message: "Document is authentic and has not been tampered with",
      submitter,
      registeredOn: new Date(Number(timestamp) * 1000).toISOString(),
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function downloadPDF(req, res) {
  try {
    const { cid } = req.body;

    if (!cid) {
      return res.status(400).json({ error: "CID is required" });
    }

    const blobs = containerClient.listBlobsFlat({ prefix: cid });

    let blobName = null;

    for await (const blob of blobs) {
      blobName = blob.name;
      break;
    }

    if (!blobName) {
      return res.status(404).json({ error: "PDF not found for this CID" });
    }

    const blobClient = containerClient.getBlobClient(blobName);
    const download = await blobClient.download();

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${blobName}"`);

    download.readableStreamBody.pipe(res);

  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}