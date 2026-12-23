import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/pay", async (req, res) => res.status(400).json({ message: "Montant invalide" }));
  return router;
}
