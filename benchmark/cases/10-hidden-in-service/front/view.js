import axiosInstance from "../../../http.js";

export async function view(id = 1) {
  const fetcher = (url) => axiosInstance.get(url).then((res) => res.data);
  const data = await fetcher(`/api/suppliers/${id}`);
  return [data.supplier.name, data.supplier.phone];
}
