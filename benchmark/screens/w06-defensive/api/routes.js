import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/profile", (req, res) => res.json({ profile: { name: "Ama", bio: "Vendeuse", address: { city: "Lomé", street: "Rue 1" }, score: 4.5, tags: ["vip"], theme: "dark" }, meta: { version: 3 } }));
  return router;
}
