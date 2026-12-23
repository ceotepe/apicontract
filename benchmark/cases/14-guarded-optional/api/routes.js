import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/products/:id", async (req, res) => {
    const product = { id: 1, name: "Riz" };
    if (req.params.id === "2") product.promo = { label: "-10%" };
    return res.status(200).json({ product });
  });
  return router;
}
