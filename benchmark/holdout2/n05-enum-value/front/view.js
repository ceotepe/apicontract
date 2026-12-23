import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const LABELS = { PAID: "Payée", OPEN: "Ouverte" };
  const { data } = await axiosInstance.get(`/api/bills/${id}`);
  return [LABELS[data.bill.status]];
}
