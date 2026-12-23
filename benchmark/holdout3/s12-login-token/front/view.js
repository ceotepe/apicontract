import axiosInstance from "../../../http.js";

export async function view() {
  const { data } = await axiosInstance.post("/api/auth/login", { email: "a@test.invalid" });
  return [data.user.name, data.accessToken.length];
}
