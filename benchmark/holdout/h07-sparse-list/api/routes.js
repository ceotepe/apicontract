import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/suppliers", async (req, res) => {
    return res.status(200).json({ suppliers: [{ id: 1, name: "Kofi" }, { id: 2, name: "Ama", phone: "90000000" }] });
  });
  return router;
}
