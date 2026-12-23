import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/contacts/:id", async (req, res) => {
    return res.status(200).json({ contact: { id: 1, phone: "90000000" } });
  });
  return router;
}
