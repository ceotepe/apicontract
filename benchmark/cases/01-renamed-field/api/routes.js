import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/users/:id", async (req, res) => {
    return res.status(200).json({ user: { id: 1, full_name: "Ama" } });
  });
  return router;
}
