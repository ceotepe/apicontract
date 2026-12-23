import express from "express";

export function createRouter() {
  const router = express.Router();
  router.put("/api/users/:id", async (req, res) => {
    return res.status(200).json({ message: "Updated!" });
  });
  return router;
}
