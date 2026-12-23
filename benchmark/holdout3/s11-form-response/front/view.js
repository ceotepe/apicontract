import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.post("/api/orders", { label: "Riz" });
  return [data.id];
}
