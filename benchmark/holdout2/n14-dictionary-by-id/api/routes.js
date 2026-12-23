import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/prices", async (req, res) => {
    return res.status(200).json({ prices: { 10: 500, 11: 700 } });
  });
  return router;
}
