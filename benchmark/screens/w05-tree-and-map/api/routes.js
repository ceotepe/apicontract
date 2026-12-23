import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/categories", (req, res) => res.json({ categories: [{ id: 1, name: "Maison", children: [{ id: 2, name: "Cuisine", children: [] }] }], counts: { 1: 4, 2: 3 } }));
  router.get("/api/planning", (req, res) => res.json({ "2026-12-23": [{ start: "08:00", end: "12:00", agent: { name: "Yao" } }], "2026-12-24": [] }));
  return router;
}
