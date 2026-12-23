import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/products/:id", (req, res) => res.json({ product: { id: 3, name: "Riz 5kg", price: 4500, stock: 12, category: { id: 2, label: "Épicerie" }, images: ["a.png", "b.png"], isActive: true, unit: "KG" } }));
  router.put("/api/products/:id", (req, res) => { const { name, price, unit } = req.body; res.json({ product: { id: 3, name, price, unit, updatedAt: "2026-12-23T08:00:00Z" }, message: "ok" }); });
  return router;
}
