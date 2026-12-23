import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/delivery");
  return [["PENDING", "ON_WAY"].includes(data.delivery.status) ? "En cours" : undefined];
}
