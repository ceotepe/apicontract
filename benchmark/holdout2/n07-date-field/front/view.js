import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const { data } = await axiosInstance.get(`/api/events/${id}`);
  return [new Date(data.event.createdAt).getTime()];
}
