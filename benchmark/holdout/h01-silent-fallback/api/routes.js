import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/orders", async (req, res) => {
    return res.status(200).json({ order_list: [{ id: 1 }] });
  });
  return router;
}
