import axiosInstance from "../../../http.js";

export async function view() {
  try {
    const { data } = await axiosInstance.post("/api/login", { email: "a@example.com" });
    return [data.token];
  } catch (err) {
    return [err.response.data.error];
  }
}
