import { parseCSV } from "../utils/parseCSV.js";
import {
  getPdfDownloadByCid,
  storeStudents,
  verifyPdfBuffer,
} from "../utils/storeStudent.js";
import { validateStudentsWithN8n } from "../utils/validateWithN8n.js";

export async function validateCSV(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "CSV is required" });
    }

    const students = parseCSV(req.file.buffer);
    const validation = await validateStudentsWithN8n({
      students,
      uploadedBy: req.user?.email,
    });

    if (!validation.valid) {
      return res.status(422).json({
        success: false,
        message: "CSV validation failed",
        issues: validation.issues,
        summary: validation.summary,
      });
    }

    const storeResult = await storeStudents(students);

    return res.status(200).json({
      success: true,
      message: "CSV validation passed and documents were stored",
      validation: {
        valid: validation.valid,
        issues: validation.issues,
        summary: validation.summary,
      },
      storeResult,
    });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function store(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "CSV is required" });
    }

    const students = parseCSV(req.file.buffer);
    const storeResult = await storeStudents(students);

    return res.json(storeResult);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}

export async function verify(req, res) {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "PDF file is required" });
    }

    const verification = await verifyPdfBuffer(req.file.buffer);
    return res.json(verification);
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

    const download = await getPdfDownloadByCid(cid);

    if (!download) {
      return res.status(404).json({ error: "PDF not found for this CID" });
    }

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${download.blobName}"`);

    download.stream.pipe(res);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
