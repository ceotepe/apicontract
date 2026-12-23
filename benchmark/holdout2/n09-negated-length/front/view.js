import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/alerts");
  if (!data.alerts?.length) return ["aucune", data.total];
  return data.alerts.map((a) => a.id);
}
