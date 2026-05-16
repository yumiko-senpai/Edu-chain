import express from "express";
import * as dotenv from "dotenv";
import documentRoutes from "../src/routes/document.js";
import adminRoutes from "../src/routes/admin.js"
import mongoose from "mongoose"
import cors from "cors"
import { requireAdmin } from "./middleware/admincheck.js";
dotenv.config();

const app = express();
app.use(express.json());
app.use(cors())

app.use("/api/documents", documentRoutes);

app.use("/admin", adminRoutes);

mongoose.connect(process.env.MONGO_URI).then(() => {
    console.log("MongoDB Connected");
  })
  .catch((err) => {
    console.log(err);
  });

const PORT = process.env.PORT
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));

