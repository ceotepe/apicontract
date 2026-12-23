import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/item", async (req, res) => {
    return res.status(200).json({"item": {"id": 1, "name": "RIZ"}});
  });
  return router;
}
