import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/article", async (req, res) => {
    return res.status(200).json({"article": {"id": 1, "name": "Riz"}});
  });
  return router;
}
