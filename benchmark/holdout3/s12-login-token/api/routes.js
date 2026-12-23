import express from "express";

export function createRouter() {
  const router = express.Router();
  router.post("/api/auth/login", async (req, res) => {
    return res.status(200).json({"user": {"id": 1, "name": "Ama"}, "accessToken": "eyJhbGciOiJIUzI1NiJ9.eyJpZCI6InRlc3QifQ.c2lnbmF0dXJlLWRlLXRlc3Q"});
  });
  return router;
}
