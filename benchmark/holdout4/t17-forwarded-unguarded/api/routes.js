import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/trip", async (req, res) => {
    return res.status(200).json({"trip": {"id": 1, "start": "Lomé"}});
  });
  return router;
}
