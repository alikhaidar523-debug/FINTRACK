const jwt = require("jsonwebtoken");

function requireAuth(req, res, next) {
  const token = req.cookies.fintrack_session;
  if (!token) return res.status(401).json({ message: "Silakan masuk terlebih dahulu." });

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = { id: payload.sub };
    next();
  } catch {
    res.clearCookie("fintrack_session");
    return res.status(401).json({ message: "Sesi berakhir. Silakan masuk kembali." });
  }
}

module.exports = { requireAuth };
