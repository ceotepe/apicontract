import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/users", async (req, res) => {
    return res.status(200).json({ users: [{ id: 2, name: "Kofi" }, { id: 1, name: "Ama" }] });
  });
  return router;
}
