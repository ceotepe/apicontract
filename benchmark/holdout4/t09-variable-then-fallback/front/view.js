import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.get("/api/user");
  const { nickname } = data.user;
  return [nickname || data.user.name];
}
