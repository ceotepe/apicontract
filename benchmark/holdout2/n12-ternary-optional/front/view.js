import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/people/${id}`);
  return [data.person.nickname ? data.person.nickname : data.person.lastName];
}
