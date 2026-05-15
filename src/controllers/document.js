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

const containerClient = blobServiceClient.getContainerClient(
  AZURE_CONTAINER_NAME
);

const MAX_SIZE = 50 * 1024 * 1024;

const ABI = [
  "function storeHash(bytes32 docHash) external",
  "function verifyHash(bytes32 docHash) view returns (bool, address, uint256)"
];

function getContract(withSigner = false) {
  const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);

  if (withSigner) {
    const signer = new ethers.Wallet(process.env.PRIVATE_KEY, provider);
    return new ethers.Contract(process.env.CONTRACT_ADDRESS, ABI, signer);
  }

  return new ethers.Contract(process.env.CONTRACT_ADDRESS, ABI, provider);
}

function hashBuffer(buffer) {
  return "0x" + createHash("sha256").update(buffer).digest("hex");
}

export async function generateSAS(req, res) {
  try {
    const { size } = req.body;

    if (size > MAX_SIZE) {
      return res.status(400).json({
        error: "File too large",
      });
    }

    const blobName = `${uuidv4()}.pdf`;

    const startsOn = new Date(Date.now() - 5 * 60 * 1000);

    const expiresOn = new Date(Date.now() + 15 * 60 * 1000);

    const sasToken = generateBlobSASQueryParameters(
      {
        containerName: AZURE_CONTAINER_NAME,
        blobName,
        permissions: BlobSASPermissions.parse("cw"),
        startsOn,
        expiresOn,
      },
      sharedKeyCredential
    ).toString();

    const blobClient =
      containerClient.getBlockBlobClient(blobName);

    return res.json({
      sasUrl: `${blobClient.url}?${sasToken}`,
      blobName,
    });

  } catch (err) {
    return res.status(500).json({
      error: err.message,
    });
  }
}

export async function store(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "CSV is required" });
    }

    const students = parseCSV(req.file.buffer);

    const contract = getContract(true);
    const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
    const signer = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

    let nonce = await signer.getNonce();

    const containerClient =
      blobServiceClient.getContainerClient(
        process.env.AZURE_CONTAINER_NAME
      );

    const results = [];

    for (const student of students) {
      try {
        // 1. Generate PDF
        const pdfBuffer = await generatePDF(student);

        // 2. Create blob name
        const blobName = `${Date.now()}-${student.email}.pdf`;

        const blobClient =
          containerClient.getBlockBlobClient(blobName);

        // 3. Upload PDF to Azure
        await blobClient.uploadData(pdfBuffer, {
          blobHTTPHeaders: {
            blobContentType: "application/pdf",
          },
        });

        // 4. Hash PDF (same buffer)
        const hash = hashBuffer(pdfBuffer);

        // 5. Store hash on blockchain
        const tx = await contract.storeHash(hash, {
          nonce: nonce++,
        });

        await tx.wait();

        results.push({
          student: student.name,
          email: student.email,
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

    return res.json({
      success: true,
      total: results.length,
      results,
    });

  } catch (err) {
    return res.status(500).json({
      error: err.message,
    });
  }
}

export async function verify(req, res) {
  try {
    const { blobName } = req.body;

    if (!blobName) {
      return res.status(400).json({
        error: "blobName is required",
      });
    }

    const blobClient =
      containerClient.getBlobClient(blobName);

    const exists = await blobClient.exists();

    if (!exists) {
      return res.status(404).json({
        error: "File not found in Azure",
      });
    }

    const download =
      await blobClient.download();

    const chunks = [];

    for await (const chunk of download.readableStreamBody) {
      chunks.push(chunk);
    }

    const pdfBuffer = Buffer.concat(chunks);

    const hash = hashBuffer(pdfBuffer);

    const contract = getContract(false);

    const [existsOnChain, submitter, timestamp] =
      await contract.verifyHash(hash);

    if (!existsOnChain) {
      return res.json({
        verified: false,
        message:
          "Document not found on blockchain",
      });
    }

    return res.json({
      verified: true,
      message:
        "Document is authentic and untampered",
      submitter,
      registeredOn: new Date(
        Number(timestamp) * 1000
      ).toISOString(),
    });

  } catch (err) {
    return res.status(500).json({
      error: err.message,
    });
  }
}

