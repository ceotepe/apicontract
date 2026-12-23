import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/users/:id", async (req, res) => {
    return res.status(404).json({ statusCode: 404, message: "Introuvable" });
  });
  return router;
}
