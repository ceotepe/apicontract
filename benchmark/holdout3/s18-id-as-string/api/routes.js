import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/rows", async (req, res) => {
    return res.status(200).json({"rows": [{"id": 1, "name": "A"}, {"id": 2, "name": "B"}]});
  });
  return router;
}
