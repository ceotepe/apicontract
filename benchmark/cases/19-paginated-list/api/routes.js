import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/orders", async (req, res) => {
    const page = Number(req.query.page ?? 1);
    return res.status(200).json({ items: [{ id: 1, total: 10 }], page, count: 1 });
  });
  return router;
}
