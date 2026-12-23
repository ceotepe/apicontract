import axiosInstance from "../../../http.js";

const LABELS = { PAID: "Payée", PENDING: "En attente", CANCELED: "Annulée" };

export async function view() {
  const { data } = await axiosInstance.get("/api/sales", { params: { page: 1 } });
  const rows = data?.sales ?? [];
  const paid = rows.filter((s) => s.status === "PAID");
  return [
    `${data.paginationTotal} ventes`, `${paid.length} payées`, `reste ${data.totals.amount - data.totals.paid}`,
    ...rows.map((s) => {
      const total = s.items.reduce((sum, i) => sum + i.qty * i.unitPrice, 0);
      return [s.reference, LABELS[s.status], s.customer?.name || "Client de passage", total, new Date(s.createdAt).getUTCDate()].join(" | ");
    }),
  ];
}
