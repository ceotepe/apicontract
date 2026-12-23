import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/sales", (req, res) => res.json({
    sales: [
      { id: 1, reference: "V-001", status: "PAID", customer: { id: 5, name: "Afi", phone: "90000001" }, items: [{ qty: 2, unitPrice: 500 }, { qty: 1, unitPrice: 250 }], createdAt: "2026-12-20T10:00:00Z" },
      { id: 2, reference: "V-002", status: "PENDING", customer: null, items: [{ qty: 3, unitPrice: 100 }], createdAt: "2026-12-21T10:00:00Z" },
    ], paginationTotal: 2, totals: { amount: 1550, paid: 1250 },
  }));
  return router;
}
