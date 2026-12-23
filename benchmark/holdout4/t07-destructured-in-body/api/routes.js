import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/contact", async (req, res) => {
    return res.status(200).json({"contact": {"id": 1, "name": "Ama"}});
  });
  return router;
}
