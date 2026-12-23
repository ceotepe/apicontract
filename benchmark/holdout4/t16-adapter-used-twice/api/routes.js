import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/pack", async (req, res) => {
    return res.status(200).json({"pack": {"id": 1, "label": "Lot"}});
  });
  return router;
}
