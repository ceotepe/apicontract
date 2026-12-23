import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/book", async (req, res) => {
    return res.status(200).json({"book": {"id": 1, "writer": "Ama"}});
  });
  return router;
}
