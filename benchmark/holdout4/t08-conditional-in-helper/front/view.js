import axiosInstance from "../../../http.js";

const withRegion = (name, region) => (region ? `${name} (${region})` : name);

export async function view() {
  const { data } = await axiosInstance.get("/api/city");
  return [withRegion(data.city.name, data.city.region)];
}
