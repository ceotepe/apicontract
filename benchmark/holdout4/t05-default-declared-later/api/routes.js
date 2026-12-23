import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/room", async (req, res) => {
    return res.status(200).json({"room": {"id": 1, "name": "A"}});
  });
  return router;
}
