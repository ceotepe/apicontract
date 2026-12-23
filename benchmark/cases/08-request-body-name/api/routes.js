import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/cart", async (req, res) => {
    const { productId, quantity } = req.body;
    return res.status(201).json({ line: { productId, quantity } });
  });
  return router;
}
