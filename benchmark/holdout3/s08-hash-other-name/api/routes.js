import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/member", async (req, res) => {
    return res.status(200).json({"member": {"id": 1, "name": "Ama", "digest": "$2b$10$abcdefghijklmnopqrstuuABCDEFGHIJKLMNOPQRSTUVWXYZ01234"}});
  });
  return router;
}
