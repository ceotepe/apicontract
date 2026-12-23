import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/users/${id}`);
  return [data.user.id, data.user.name];
}
