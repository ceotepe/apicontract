import axiosInstance from "../../../http.js";

export async function view() {
  const endpoints = { cart: { list: "/api/cart/list" } };
  const userId = 3;
  const { data } = await axiosInstance.get(`${endpoints.cart.list}/${userId}`);
  return data.carts.map((x) => x.status);
}
