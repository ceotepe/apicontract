import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/person", async (req, res) => {
    return res.status(200).json({"person": {"id": 1, "type": "1"}});
  });
  return router;
}
