import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/invoices");
  return data.invoices.filter((i) => i.status === "paid").map((i) => i.id);
}
