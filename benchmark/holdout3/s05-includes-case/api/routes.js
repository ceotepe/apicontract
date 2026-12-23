import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/delivery", async (req, res) => {
    return res.status(200).json({"delivery": {"id": 1, "status": "pending"}});
  });
  return router;
}
