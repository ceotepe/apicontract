import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/basket", async (req, res) => {
    return res.status(200).json({"total": {"amount": 10, "currency": "XOF"}});
  });
  return router;
}
