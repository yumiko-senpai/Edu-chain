import { Router } from "express";
import multer from "multer";

import {
  store,
  verify,
  generateSAS,
} from "../controllers/document.js";

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
});

// CSV upload still uses multer
router.post(
  "/store",
  upload.single("csv"),
  store
);

// Azure SAS generation
router.post(
  "/generate-sas",
  generateSAS
);

// verification no longer uses multer
router.post(
  "/verify",
  verify
);

export default router;