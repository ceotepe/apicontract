import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/reports/${id}`);
  if (data.status === "done") return [data.url];
  return [data.status];
}
