import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/sales/:id", async (req, res) => {
    const sale = { id: 1, customer: req.params.id === "1" ? null : { name: "Ama" } };
    return res.status(200).json({ sale });
  });
  return router;
}
