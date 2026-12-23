import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/totals", async (req, res) => {
    return res.status(200).json({ total: "12,50" });
  });
  return router;
}
