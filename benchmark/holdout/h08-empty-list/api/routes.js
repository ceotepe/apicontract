import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/lots", async (req, res) => {
    return res.status(200).json({ lots: [] });
  });
  return router;
}
