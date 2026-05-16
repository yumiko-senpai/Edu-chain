import express from "express";
import { Router } from "express";
import multer from "multer";
import { store, verify } from "../controllers/document.js";
import { requireAdmin } from "../middleware/admincheck.js";
import { downloadPDF } from "../controllers/document.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post("/store", requireAdmin, upload.single("csv"), store);  
router.post("/verify", upload.single("pdf"), verify); 
router.post("/download", downloadPDF);                    

export default router;