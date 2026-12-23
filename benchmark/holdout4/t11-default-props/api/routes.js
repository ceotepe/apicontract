import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/seller", async (req, res) => {
    return res.status(200).json({"seller": {"id": 1, "name": "Kofi"}});
  });
  return router;
}
