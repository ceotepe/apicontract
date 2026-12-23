import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/agencies");
  return data.agencies.map((a) => a.name);
}
