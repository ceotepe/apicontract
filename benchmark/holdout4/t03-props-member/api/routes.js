import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/order", async (req, res) => {
    return res.status(200).json({"order": {"id": 1, "ref": "C-1"}});
  });
  return router;
}
