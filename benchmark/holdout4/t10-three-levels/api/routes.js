import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/shop", async (req, res) => {
    return res.status(200).json({"shop": {"id": 1, "name": "Centre"}});
  });
  return router;
}
