import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/profile", async (req, res) => {
    return res.status(200).json({ user: { name: "Ama" } });
  });
  return router;
}
