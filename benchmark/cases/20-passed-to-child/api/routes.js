import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/me", async (req, res) => {
    const user = { id: 1, name: "Ama" };
    return res.status(200).json({ user: { ...user, role: "ADMIN" } });
  });
  return router;
}
