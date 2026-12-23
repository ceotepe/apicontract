import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/staff", async (req, res) => {
    return res.status(200).json({"users": [{"id": 1, "name": "Ama", "password": "$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234"}]});
  });
  return router;
}
