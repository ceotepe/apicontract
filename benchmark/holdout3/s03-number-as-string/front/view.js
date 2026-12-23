import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/person");
  return [data.person.type === 1 ? "Particulier" : data.person.type === 2 ? "Société" : undefined];
}
