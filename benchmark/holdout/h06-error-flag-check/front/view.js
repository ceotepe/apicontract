import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/me");
  if (data.error) throw new Error(data.error);
  return [data.user.name];
}
