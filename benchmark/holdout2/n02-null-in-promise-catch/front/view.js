import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const name = await axiosInstance
    .get(`/api/deliveries/${id}`)
    .then((res) => res.data.delivery.agent.name)
    .catch(() => undefined);
  return [name];
}
