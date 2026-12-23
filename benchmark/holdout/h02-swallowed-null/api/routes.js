import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/sales/:id", async (req, res) => {
    return res.status(200).json({ sale: { id: 1, customer: null } });
  });
  return router;
}
