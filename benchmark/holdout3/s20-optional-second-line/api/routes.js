import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/place", async (req, res) => {
    return res.status(200).json({"place": {"id": 1, "address": "Rue 1"}});
  });
  return router;
}
