import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/invoices", async (req, res) => {
    return res.status(200).json({ items: [{ id: 1, total: 10 }], count: 1 });
  });
  return router;
}
