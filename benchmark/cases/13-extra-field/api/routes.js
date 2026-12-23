import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/agencies", async (req, res) => {
    return res.status(200).json({ agencies: [{ id: 1, name: "Lomé", createdAt: "2026-01-01", internalCode: "X" }], total: 1 });
  });
  return router;
}
