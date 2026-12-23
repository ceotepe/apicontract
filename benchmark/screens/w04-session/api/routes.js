import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/auth/login", (req, res) => (req.body.email && req.body.password ? res.json({ user: { id: 1, role: "ADMIN", firstName: "Ama", agency: { id: 9, name: "Lomé", features: ["stock", "mail"] } }, accessToken: "jeton-de-test" }) : res.status(400).json({ message: "Champs manquants" })));
  router.get("/api/notifications", (req, res) => res.json({ notifications: [{ id: 1, type: "STOCK", read: false, title: "Stock bas" }, { id: 2, type: "MAIL", read: true, title: "Message" }], unread: 1 }));
  return router;
}
