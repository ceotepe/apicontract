import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/search", async (req, res) => {
    return res.status(200).json({ results: [{ id: 1 }] });
  });
  return router;
}
