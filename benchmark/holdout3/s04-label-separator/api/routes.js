import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/task", async (req, res) => {
    return res.status(200).json({"task": {"id": 1, "state": "in progress"}});
  });
  return router;
}
