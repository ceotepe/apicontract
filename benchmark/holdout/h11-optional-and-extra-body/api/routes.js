import express from "express";

export function createRouter() {
  const router = express.Router();
  router.put("/api/products/:id", async (req, res) => {
    const { name, description } = req.body;
    return res.status(200).json({ product: { name, description: description ?? "" } });
  });
  return router;
}
