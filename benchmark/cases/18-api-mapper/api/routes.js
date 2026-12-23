import express from "express";

export function createRouter() {
  const router = express.Router();
  const camel = (row) => Object.fromEntries(Object.entries(row).map(([k, v]) => [k.replace(/_(.)/g, (_, x) => x.toUpperCase()), v]));
  router.get("/api/lots", async (req, res) => {
    const rows = [{ id: 1, expiry_date: "2027-01-01" }];
    return res.status(200).json({ lots: rows.map(camel) });
  });
  return router;
}
