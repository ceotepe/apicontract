import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/cart/list/:userId", async (req, res) => {
    return res.status(200).json({ carts: [{ id: 1, status: "OPEN" }] });
  });
  return router;
}
