import axiosInstance from "../../../http.js";

export async function view() {
  const res = await axiosInstance.get("/api/users");
  return res.data.users.map((u) => u.name);
}
