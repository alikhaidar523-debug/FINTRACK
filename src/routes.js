const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { z } = require("zod");
const { requireAuth } = require("./middleware/auth");

const router = express.Router();
const dateSchema = z.string().refine(v => !Number.isNaN(Date.parse(v)), "Tanggal tidak valid.");
const amountSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

function prisma(req) { return req.app.locals.prisma; }
function rupiah(value) { return Number(value); }
function monthKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}
function sessionCookie(res, token) {
  res.cookie("fintrack_session", token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", maxAge: 7 * 24 * 60 * 60 * 1000, path: "/"
  });
}

router.post("/auth/register", async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().trim().min(2).max(80),
      email: z.string().trim().email().max(150),
      password: z.string().min(8).max(72)
    }).parse(req.body);
    const db = prisma(req);
    const exists = await db.user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (exists) return res.status(409).json({ message: "Email sudah terdaftar." });

    const passwordHash = await bcrypt.hash(data.password, 12);
    const user = await db.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        passwordHash,
        emergencyFund: { create: {} }
      },
      select: { id: true, name: true, email: true }
    });
    const token = jwt.sign({}, process.env.JWT_SECRET, { subject: user.id, expiresIn: "7d" });
    sessionCookie(res, token);
    res.status(201).json({ user });
  } catch (err) { next(err); }
});

router.post("/auth/login", async (req, res, next) => {
  try {
    const data = z.object({ email: z.string().email(), password: z.string().min(1) }).parse(req.body);
    const user = await prisma(req).user.findUnique({ where: { email: data.email.toLowerCase() } });
    if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
      return res.status(401).json({ message: "Email atau kata sandi tidak sesuai." });
    }
    const token = jwt.sign({}, process.env.JWT_SECRET, { subject: user.id, expiresIn: "7d" });
    sessionCookie(res, token);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  } catch (err) { next(err); }
});

router.post("/auth/logout", (req, res) => {
  res.clearCookie("fintrack_session", { path: "/" });
  res.json({ message: "Kamu berhasil keluar." });
});

router.get("/auth/me", requireAuth, async (req, res, next) => {
  try {
    const user = await prisma(req).user.findUnique({
      where: { id: req.user.id }, select: { id: true, name: true, email: true, createdAt: true }
    });
    res.json({ user });
  } catch (err) { next(err); }
});

router.patch("/profile", requireAuth, async (req, res, next) => {
  try {
    const { name } = z.object({ name: z.string().trim().min(2).max(80) }).parse(req.body);
    const user = await prisma(req).user.update({
      where: { id: req.user.id }, data: { name },
      select: { id: true, name: true, email: true }
    });
    res.json({ user });
  } catch (err) { next(err); }
});

router.delete("/profile", requireAuth, async (req, res, next) => {
  try {
    await prisma(req).user.delete({ where: { id: req.user.id } });
    res.clearCookie("fintrack_session", { path: "/" });
    res.json({ message: "Akun dan data terkait berhasil dihapus." });
  } catch (err) { next(err); }
});

router.get("/dashboard", requireAuth, async (req, res, next) => {
  try {
    const db = prisma(req), userId = req.user.id;
    const [transactions, emergency, goals, budget] = await Promise.all([
      db.transaction.findMany({ where: { userId }, orderBy: { date: "desc" }, take: 8 }),
      db.emergencyFund.findUnique({ where: { userId } }),
      db.savingsGoal.findMany({ where: { userId } }),
      db.budget.findUnique({ where: { userId_month: { userId, month: monthKey() } } })
    ]);
    const all = await db.transaction.findMany({ where: { userId } });
    const income = all.filter(t => t.type === "INCOME").reduce((s,t) => s + rupiah(t.amount), 0);
    const expenses = all.filter(t => t.type === "EXPENSE").reduce((s,t) => s + rupiah(t.amount), 0);
    const savings = goals.reduce((s,g) => s + rupiah(g.balance), 0);
    const emergencyBalance = rupiah(emergency?.balance || 0n);
    const available = income - expenses - savings - emergencyBalance;
    res.json({
      summary: { income, expenses, savings, emergencyBalance, available },
      budget: budget ? { amount: rupiah(budget.amount) } : null,
      goals: goals.map(g => ({ ...g, target: rupiah(g.target), balance: rupiah(g.balance) })),
      emergency: emergency ? { target: rupiah(emergency.target), balance: emergencyBalance } : { target: 0, balance: 0 },
      recent: transactions.map(t => ({ ...t, amount: rupiah(t.amount) }))
    });
  } catch (err) { next(err); }
});

router.get("/transactions", requireAuth, async (req, res, next) => {
  try {
    const where = { userId: req.user.id };
    if (req.query.type && ["INCOME", "EXPENSE"].includes(req.query.type)) where.type = req.query.type;
    const rows = await prisma(req).transaction.findMany({ where, orderBy: { date: "desc" }, take: 300 });
    res.json({ transactions: rows.map(t => ({ ...t, amount: rupiah(t.amount) })) });
  } catch (err) { next(err); }
});

router.post("/transactions", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      type: z.enum(["INCOME", "EXPENSE"]),
      amount: amountSchema,
      category: z.string().trim().min(1).max(60),
      description: z.string().max(200).optional().default(""),
      date: dateSchema
    }).parse(req.body);
    const row = await prisma(req).transaction.create({
      data: { ...data, amount: BigInt(data.amount), date: new Date(data.date), userId: req.user.id }
    });
    res.status(201).json({ transaction: { ...row, amount: rupiah(row.amount) } });
  } catch (err) { next(err); }
});

router.put("/transactions/:id", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      type: z.enum(["INCOME", "EXPENSE"]), amount: amountSchema,
      category: z.string().trim().min(1).max(60),
      description: z.string().max(200).optional().default(""), date: dateSchema
    }).parse(req.body);
    const db = prisma(req);
    const owned = await db.transaction.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!owned) return res.status(404).json({ message: "Transaksi tidak ditemukan." });
    const row = await db.transaction.update({
      where: { id: owned.id },
      data: { ...data, amount: BigInt(data.amount), date: new Date(data.date) }
    });
    res.json({ transaction: { ...row, amount: rupiah(row.amount) } });
  } catch (err) { next(err); }
});

router.delete("/transactions/:id", requireAuth, async (req, res, next) => {
  try {
    const result = await prisma(req).transaction.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    if (!result.count) return res.status(404).json({ message: "Transaksi tidak ditemukan." });
    res.json({ message: "Transaksi berhasil dihapus." });
  } catch (err) { next(err); }
});

router.get("/budget", requireAuth, async (req, res, next) => {
  try {
    const month = typeof req.query.month === "string" ? req.query.month : monthKey();
    const budget = await prisma(req).budget.findUnique({ where: { userId_month: { userId: req.user.id, month } } });
    const [year, mon] = month.split("-").map(Number);
    const start = new Date(year, mon - 1, 1), end = new Date(year, mon, 1);
    const expenses = await prisma(req).transaction.aggregate({
      where: { userId: req.user.id, type: "EXPENSE", date: { gte: start, lt: end } },
      _sum: { amount: true }
    });
    res.json({ month, amount: rupiah(budget?.amount || 0n), spent: rupiah(expenses._sum.amount || 0n) });
  } catch (err) { next(err); }
});

router.put("/budget", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), amount: amountSchema }).parse(req.body);
    const row = await prisma(req).budget.upsert({
      where: { userId_month: { userId: req.user.id, month: data.month } },
      create: { userId: req.user.id, month: data.month, amount: BigInt(data.amount) },
      update: { amount: BigInt(data.amount) }
    });
    res.json({ budget: { ...row, amount: rupiah(row.amount) } });
  } catch (err) { next(err); }
});

router.get("/emergency", requireAuth, async (req, res, next) => {
  try {
    const db = prisma(req);
    const fund = await db.emergencyFund.upsert({ where: { userId: req.user.id }, create: { userId: req.user.id }, update: {} });
    const history = await db.emergencyFundTransaction.findMany({ where: { userId: req.user.id }, orderBy: { date: "desc" } });
    res.json({
      fund: { ...fund, target: rupiah(fund.target), balance: rupiah(fund.balance) },
      history: history.map(t => ({ ...t, amount: rupiah(t.amount) }))
    });
  } catch (err) { next(err); }
});

router.put("/emergency/target", requireAuth, async (req, res, next) => {
  try {
    const { target } = z.object({ target: amountSchema }).parse(req.body);
    const fund = await prisma(req).emergencyFund.upsert({
      where: { userId: req.user.id }, create: { userId: req.user.id, target: BigInt(target) },
      update: { target: BigInt(target) }
    });
    res.json({ fund: { ...fund, target: rupiah(fund.target), balance: rupiah(fund.balance) } });
  } catch (err) { next(err); }
});

router.post("/emergency/transactions", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      type: z.enum(["DEPOSIT", "WITHDRAWAL"]), amount: amountSchema,
      description: z.string().max(200).optional().default(""), date: dateSchema
    }).parse(req.body);
    const db = prisma(req), userId = req.user.id;
    const result = await db.$transaction(async tx => {
      const fund = await tx.emergencyFund.upsert({ where: { userId }, create: { userId }, update: {} });
      if (data.type === "WITHDRAWAL" && fund.balance < BigInt(data.amount)) {
        const error = new Error("Saldo dana darurat tidak mencukupi."); error.status = 400; throw error;
      }
      const balance = data.type === "DEPOSIT" ? fund.balance + BigInt(data.amount) : fund.balance - BigInt(data.amount);
      await tx.emergencyFund.update({ where: { userId }, data: { balance } });
      return tx.emergencyFundTransaction.create({
        data: { userId, ...data, amount: BigInt(data.amount), date: new Date(data.date) }
      });
    });
    res.status(201).json({ transaction: { ...result, amount: rupiah(result.amount) } });
  } catch (err) { next(err); }
});

router.get("/savings", requireAuth, async (req, res, next) => {
  try {
    const goals = await prisma(req).savingsGoal.findMany({
      where: { userId: req.user.id }, include: { transactions: { orderBy: { date: "desc" } } }, orderBy: { createdAt: "desc" }
    });
    res.json({ goals: goals.map(g => ({
      ...g, target: rupiah(g.target), balance: rupiah(g.balance),
      transactions: g.transactions.map(t => ({ ...t, amount: rupiah(t.amount) }))
    })) });
  } catch (err) { next(err); }
});

router.post("/savings", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      name: z.string().trim().min(2).max(80), target: amountSchema,
      targetDate: z.string().optional().nullable()
    }).parse(req.body);
    const goal = await prisma(req).savingsGoal.create({
      data: { userId: req.user.id, name: data.name, target: BigInt(data.target),
        targetDate: data.targetDate ? new Date(data.targetDate) : null }
    });
    res.status(201).json({ goal: { ...goal, target: rupiah(goal.target), balance: rupiah(goal.balance) } });
  } catch (err) { next(err); }
});

router.put("/savings/:id", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({ name: z.string().trim().min(2).max(80), target: amountSchema, targetDate: z.string().optional().nullable() }).parse(req.body);
    const db = prisma(req);
    const owned = await db.savingsGoal.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!owned) return res.status(404).json({ message: "Target tabungan tidak ditemukan." });
    const goal = await db.savingsGoal.update({ where: { id: owned.id }, data: {
      name: data.name, target: BigInt(data.target), targetDate: data.targetDate ? new Date(data.targetDate) : null
    }});
    res.json({ goal: { ...goal, target: rupiah(goal.target), balance: rupiah(goal.balance) } });
  } catch (err) { next(err); }
});

router.delete("/savings/:id", requireAuth, async (req, res, next) => {
  try {
    const db = prisma(req);
    const owned = await db.savingsGoal.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!owned) return res.status(404).json({ message: "Target tabungan tidak ditemukan." });
    if (owned.balance !== 0n) return res.status(400).json({ message: "Kosongkan saldo target sebelum menghapusnya." });
    await db.savingsGoal.delete({ where: { id: owned.id } });
    res.json({ message: "Target tabungan berhasil dihapus." });
  } catch (err) { next(err); }
});

router.post("/savings/:id/transactions", requireAuth, async (req, res, next) => {
  try {
    const data = z.object({
      type: z.enum(["DEPOSIT", "WITHDRAWAL"]), amount: amountSchema,
      description: z.string().max(200).optional().default(""), date: dateSchema
    }).parse(req.body);
    const db = prisma(req);
    const result = await db.$transaction(async tx => {
      const goal = await tx.savingsGoal.findFirst({ where: { id: req.params.id, userId: req.user.id } });
      if (!goal) { const e = new Error("Target tabungan tidak ditemukan."); e.status = 404; throw e; }
      if (data.type === "WITHDRAWAL" && goal.balance < BigInt(data.amount)) {
        const e = new Error("Saldo tabungan tidak mencukupi."); e.status = 400; throw e;
      }
      const balance = data.type === "DEPOSIT" ? goal.balance + BigInt(data.amount) : goal.balance - BigInt(data.amount);
      await tx.savingsGoal.update({ where: { id: goal.id }, data: { balance } });
      return tx.savingsTransaction.create({ data: { goalId: goal.id, ...data, amount: BigInt(data.amount), date: new Date(data.date) } });
    });
    res.status(201).json({ transaction: { ...result, amount: rupiah(result.amount) } });
  } catch (err) { next(err); }
});

module.exports = router;
