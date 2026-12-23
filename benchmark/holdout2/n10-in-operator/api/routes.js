import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/offers/:id", async (req, res) => {
    return res.status(200).json({ offer: { id: 1 } });
  });
  return router;
}
