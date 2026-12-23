import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/bill", async (req, res) => {
    return res.status(200).json({"bill": {"id": 1, "status": "OPEN"}});
  });
  return router;
}
