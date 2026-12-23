import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/weight", async (req, res) => {
    return res.status(200).json({"weight": {"value": 12}});
  });
  return router;
}
