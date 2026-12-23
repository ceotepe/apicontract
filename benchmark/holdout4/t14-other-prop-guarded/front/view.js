import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const Car = ({ model, color = "gris" }) => [model, color];

export async function view() {
  const { data } = await axiosInstance.get("/api/car");
  return _jsx(Car, { model: data.car.model, color: "bleu" });
}
