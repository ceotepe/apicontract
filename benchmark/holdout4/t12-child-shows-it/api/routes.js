import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/client", async (req, res) => {
    return res.status(200).json({"client": {"id": 1, "town": "Kara"}});
  });
  return router;
}
