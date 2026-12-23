import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/user", async (req, res) => {
    return res.status(200).json({"user": {"id": 1, "name": "Edem"}});
  });
  return router;
}
