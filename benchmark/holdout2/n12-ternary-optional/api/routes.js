import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/people/:id", async (req, res) => {
    return res.status(200).json({ person: { id: 1, lastName: "Mensah" } });
  });
  return router;
}
