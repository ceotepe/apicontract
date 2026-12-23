import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/tasks", async (req, res) => {
    return res.status(200).json({ tasks: [] });
  });
  return router;
}
