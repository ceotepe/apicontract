import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/staff");
  return data.users.map((u) => u.name);
}
