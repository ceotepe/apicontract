import axiosInstance from "../../../http.js";

export async function view() {
  const card = ({ user }) => [user.name, user.role];
  const { data } = await axiosInstance.get("/api/me");
  return card({ user: data.user });
}
