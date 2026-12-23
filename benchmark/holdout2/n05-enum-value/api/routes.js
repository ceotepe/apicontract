import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/bills/:id", async (req, res) => {
    return res.status(200).json({ bill: { id: 1, status: "paid" } });
  });
  return router;
}
