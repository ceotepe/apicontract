import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/invoices", async (req, res) => {
    return res.status(200).json({"invoices": [{"id": 1, "status": "PAID"}]});
  });
  return router;
}
