import dotenv from "dotenv";
import { createHash } from "crypto";
import { ethers } from "ethers";
import {
    BlobServiceClient,
    StorageSharedKeyCredential,
} from "@azure/storage-blob";
import { generatePDF } from "./generatePDF.js";

dotenv.config();

const ABI = [
    "function storeHash(bytes32 docHash) external",
    "function verifyHash(bytes32 docHash) view returns (bool, address, uint256)",
];

function requiredEnv(name) {
    const value = process.env[name];
    if (!value) {
        throw new Error(`${name} is required`);
    }
    return value;
}

function getContract(withSigner = false) {
    const provider = new ethers.JsonRpcProvider(requiredEnv("RPC_URL"));

    if (withSigner) {
        const signer = new ethers.Wallet(requiredEnv("PRIVATE_KEY"), provider);
        return {
            contract: new ethers.Contract(requiredEnv("CONTRACT_ADDRESS"), ABI, signer),
            signer,
        };
    }

    return {
        contract: new ethers.Contract(requiredEnv("CONTRACT_ADDRESS"), ABI, provider),
    };
}

function getContainerClient() {
    const accountName = requiredEnv("AZURE_STORAGE_ACCOUNT_NAME");
    const accountKey = requiredEnv("AZURE_STORAGE_ACCOUNT_KEY");
    const containerName = requiredEnv("AZURE_CONTAINER_NAME");

    const sharedKeyCredential = new StorageSharedKeyCredential(accountName, accountKey);
    const blobServiceClient = new BlobServiceClient(
        `https://${accountName}.blob.core.windows.net`,
        sharedKeyCredential
    );

    return blobServiceClient.getContainerClient(containerName);
}

function safeFilePart(value, fallback) {
    return String(value || fallback)
        .trim()
        .replace(/\s+/g, "_")
        .replace(/[^a-zA-Z0-9._-]/g, "");
}

export function hashBuffer(buffer) {
    return "0x" + createHash("sha256").update(buffer).digest("hex");
}

export async function storeStudents(students) {
    if (!Array.isArray(students) || students.length === 0) {
        return {
            success: false,
            total: 0,
            results: [],
            message: "No student rows found in CSV",
        };
    }

    const containerClient = getContainerClient();
    const { contract, signer } = getContract(true);
    let nonce = await signer.getNonce();
    const results = [];

    for (const student of students) {
        const studentName = String(student.name || "").trim();

        try {
            const cid = String(student.cid || "").trim();

            if (!cid) {
                throw new Error("Student CID is required");
            }

            if (!studentName) {
                throw new Error("Student name is required");
            }

            const pdfBuffer = await generatePDF(student);
            const hash = hashBuffer(pdfBuffer);
            const [existsOnChain] = await contract.verifyHash(hash);
            const blobName = `${safeFilePart(cid, "unknown-cid")}-${safeFilePart(
                studentName,
                "student"
            )}.pdf`;
            const blobClient = containerClient.getBlockBlobClient(blobName);

            await blobClient.uploadData(pdfBuffer, {
                blobHTTPHeaders: { blobContentType: "application/pdf" },
            });

            if (existsOnChain) {
                results.push({
                    student: studentName,
                    cid,
                    blobName,
                    fileURL: blobClient.url,
                    hash,
                    message: "Already stored on blockchain",
                });
                continue;
            }

            const tx = await contract.storeHash(hash, { nonce: nonce++ });
            await tx.wait();

            results.push({
                student: studentName,
                cid,
                blobName,
                fileURL: blobClient.url,
                hash,
                txHash: tx.hash,
            });
        } catch (studentError) {
            results.push({
                student: studentName || "Unknown student",
                cid: student.cid,
                error: studentError.message,
            });
        }
    }

    return {
        success: true,
        total: results.length,
        results,
    };
}

export async function verifyPdfBuffer(pdfBuffer) {
    const hash = hashBuffer(pdfBuffer);
    const { contract } = getContract(false);
    const [existsOnChain, submitter, timestamp] = await contract.verifyHash(hash);

    if (!existsOnChain) {
        return {
            verified: false,
            message: "Document not found on blockchain - it may have been tampered with",
        };
    }

    return {
        verified: true,
        message: "Document is authentic and has not been tampered with",
        submitter,
        registeredOn: new Date(Number(timestamp) * 1000).toISOString(),
    };
}

export async function getPdfDownloadByCid(cid) {
    if (!cid) {
        throw new Error("CID is required");
    }

    const containerClient = getContainerClient();
    const blobs = containerClient.listBlobsFlat({ prefix: cid });
    let blobName = null;

    for await (const blob of blobs) {
        blobName = blob.name;
        break;
    }

    if (!blobName) {
        return null;
    }

    const blobClient = containerClient.getBlobClient(blobName);
    const download = await blobClient.download();

    return {
        blobName,
        stream: download.readableStreamBody,
    };
}
