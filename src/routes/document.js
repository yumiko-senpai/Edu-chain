import { Router } from "express";
import multer from "multer";
import { downloadPDF, store, validateCSV, verify } from "../controllers/document.js";
import { requireAdmin } from "../middleware/admincheck.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post("/validate-csv", requireAdmin, upload.single("csv"), validateCSV);
router.post("/store", requireAdmin, upload.single("csv"), store);
router.post("/verify", upload.single("pdf"), verify);
router.post("/download", downloadPDF);

export default router;
