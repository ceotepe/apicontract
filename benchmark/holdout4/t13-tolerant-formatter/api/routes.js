import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/bill", async (req, res) => {
    return res.status(200).json({"bill": {"id": 1, "issued": "2026-01-02"}});
  });
  return router;
}
