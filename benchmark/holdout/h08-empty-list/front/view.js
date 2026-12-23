import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/lots");
  return [data.lots[0]?.name ?? "aucun", data.lots.length];
}
