import express from "express";

export function createRouter() {
  const router = express.Router();
  router.put("/api/customers/:id", async (req, res) => {
    const { first_name } = req.body;
    return res.status(200).json({ customer: { first_name } });
  });
  return router;
}
