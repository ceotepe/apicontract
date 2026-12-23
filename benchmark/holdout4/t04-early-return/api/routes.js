import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/product", async (req, res) => {
    return res.status(200).json({"product": {"id": 1, "price": 500}});
  });
  return router;
}
