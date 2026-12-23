import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/orders", async (req, res) => {
    return res.status(200).json({"order": {"id": 7}});
  });
  return router;
}
