import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/login", async (req, res) => {
    if (!req.body.password) return res.status(400).json({ statusCode: 400, message: "Mot de passe requis" });
    return res.status(200).json({ token: "t" });
  });
  return router;
}
