import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.patch(`/api/users/${id}`, { name: "Ama" });
  return [data.message];
}
