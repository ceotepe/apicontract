import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/car", async (req, res) => {
    return res.status(200).json({"car": {"id": 1, "brand": "X"}});
  });
  return router;
}
