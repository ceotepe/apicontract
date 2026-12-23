import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/variant", async (req, res) => {
    return res.status(200).json({"variant": {"id": 1, "sku": "R-1"}});
  });
  return router;
}
