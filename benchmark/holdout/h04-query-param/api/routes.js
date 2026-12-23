import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/stock", async (req, res) => {
    const { agencyId } = req.query;
    return res.status(200).json({ filter: { agencyId }, items: [] });
  });
  return router;
}
