import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/events/:id", async (req, res) => {
    return res.status(200).json({ event: { id: 1, created_on: "2026-01-01" } });
  });
  return router;
}
