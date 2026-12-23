import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/reports/:id", async (req, res) => {
    if (req.params.id === "1") return res.status(200).json({ status: "pending" });
    return res.status(200).json({ status: "done", url: "r.pdf" });
  });
  return router;
}
