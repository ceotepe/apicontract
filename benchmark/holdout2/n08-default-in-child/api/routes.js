import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/agency", async (req, res) => {
    return res.status(200).json({ agency: { id: 1, name: "Lomé" } });
  });
  return router;
}
