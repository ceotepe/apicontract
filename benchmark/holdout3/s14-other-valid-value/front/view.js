import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/bill");
  return [data.bill.status === "PAID" ? "Payée" : "Ouverte"];
}
