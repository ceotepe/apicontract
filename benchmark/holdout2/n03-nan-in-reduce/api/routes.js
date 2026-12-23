import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/quotes", async (req, res) => {
    return res.status(200).json({ lines: [{ qty: 2, price: "1 200" }, { qty: 1, price: "300" }] });
  });
  return router;
}
