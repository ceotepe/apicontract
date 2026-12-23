import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/city", async (req, res) => {
    return res.status(200).json({"city": {"id": 1, "name": "Lomé"}});
  });
  return router;
}
