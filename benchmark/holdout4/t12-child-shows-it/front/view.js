import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const City = ({ city }) => [city];

export async function view() {
  const { data } = await axiosInstance.get("/api/client");
  return _jsx(City, { city: data.client.city });
}
