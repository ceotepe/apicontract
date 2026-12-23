import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/kiosks", async (req, res) => {
    return res.status(200).json({"kiosks": [{"id": 1, "name": "Borne", "token": "k7Qz-19ab"}]});
  });
  return router;
}
