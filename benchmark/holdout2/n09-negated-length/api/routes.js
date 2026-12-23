import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/alerts", async (req, res) => {
    return res.status(200).json({ total: 0 });
  });
  return router;
}
