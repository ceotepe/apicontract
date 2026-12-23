import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/users", async (req, res) => {
    return res.status(200).json({ data: [{ id: 1, name: "Ama" }] });
  });
  return router;
}
