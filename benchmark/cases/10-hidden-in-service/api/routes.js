import express from "express";

export function createRouter() {
  const router = express.Router();
  const toPublic = (row) => ({ id: row.id, name: row.name });
  const findSupplier = async () => toPublic({ id: 1, name: "Kofi", phone: "90000000" });
  router.get("/api/suppliers/:id", async (req, res) => {
    const supplier = await findSupplier(req.params.id);
    return res.status(200).json({ supplier });
  });
  return router;
}
