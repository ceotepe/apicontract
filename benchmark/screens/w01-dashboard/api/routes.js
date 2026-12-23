import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/stats", (req, res) => res.json({
    week: { income: 1200, outflow: 300, days: [{ day: "2026-12-21", total: 700 }, { day: "2026-12-22", total: 500 }] },
    topSellers: [{ id: 1, firstName: "Ama", lastName: "Koffi", salesCount: 12 }, { id: 2, firstName: "Yao", lastName: null, salesCount: 4 }],
    currency: { code: "XOF", symbol: "CFA" }, generatedAt: "2026-12-23T08:00:00Z",
  }));
  return router;
}
