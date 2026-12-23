import axiosInstance from "../../../http.js";

export async function view() {
  try {
    const { data } = await axiosInstance.post("/api/pay", {});
    return [data.ok];
  } catch (error) {
    const body = error.response?.data;
    if (body?.code === "CARD_LOCKED") return ["bloquée"];
    return [body.message];
  }
}
