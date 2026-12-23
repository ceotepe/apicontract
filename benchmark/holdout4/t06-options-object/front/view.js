import axiosInstance from "../../../http.js";

const format = (value, { unit = "kg" } = {}) => `${value} ${unit}`;

export async function view() {
  const { data } = await axiosInstance.get("/api/weight");
  return [format(data.weight.value, { unit: data.weight.unit })];
}
