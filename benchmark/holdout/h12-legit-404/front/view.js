import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  try {
    const { data } = await axiosInstance.get(`/api/users/${id}`);
    return [data.user.name];
  } catch (error) {
    return [error.response.data.message];
  }
}
