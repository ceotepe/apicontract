import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/deliveries/:id", async (req, res) => {
    return res.status(200).json({ delivery: { id: 1, agent: null } });
  });
  return router;
}
