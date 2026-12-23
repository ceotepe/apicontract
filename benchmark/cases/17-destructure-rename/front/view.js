import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/users/${id}`);
  const { full_name: fullName } = data.user;
  return [fullName];
}
