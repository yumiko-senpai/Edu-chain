import express from "express";

import { adminLogin, createAdmin } from "../controllers/admin.js";

const router = express.Router();

router.post("/register", createAdmin);
router.post("/login", adminLogin);

export default router;