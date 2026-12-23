import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/logs", async (req, res) => {
    return res.status(200).json({"logs": [{"id": 1, "label": "Login", "token": "eyJhbGciOiJIUzI1NiJ9.eyJpZCI6InRlc3QifQ.c2lnbmF0dXJlLWRlLXRlc3Q"}]});
  });
  return router;
}
