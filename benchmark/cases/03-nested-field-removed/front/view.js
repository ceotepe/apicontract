import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/me");
  return [data.user.name, data.user.profile.avatar];
}
