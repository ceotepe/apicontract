import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/tag", async (req, res) => {
    return res.status(200).json({"tag": {"id": 1, "code": "promo-juin"}});
  });
  return router;
}
