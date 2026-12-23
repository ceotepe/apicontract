import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/account", async (req, res) => {
    return res.status(200).json({"account": {"id": 1, "name": "Ama", "passwordChange": true, "passwordUpdatedAt": "2026-01-01T00:00:00Z"}});
  });
  return router;
}
