import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/products/:id", async (req, res) => {
    return res.status(200).json({ product: { id: 1, price: "12.50" } });
  });
  return router;
}
