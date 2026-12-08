require("dotenv").config();
const express = require("express");
const path = require("path");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const { PrismaClient } = require("@prisma/client");

const app = express();
const prisma = new PrismaClient();
app.locals.prisma = prisma;

app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.APP_ORIGIN || "http://localhost:3000",
  credentials: true
}));
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());
app.use("/api/auth", rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false }));
app.use("/api", require("./src/routes"));

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({
    message: err.status && err.status < 500 ? err.message : "Terjadi kesalahan pada server."
  });
});

const port = Number(process.env.PORT || 3000);
app.listen(port, () => console.log(`FINTRACK berjalan di http://localhost:${port}`));

process.on("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(0);
});
