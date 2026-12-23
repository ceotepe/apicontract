import axiosInstance from "../../../http.js";
import { jsx as _jsx } from "../../../jsx.js";

const toCell = (pack) => ({ label: pack.label, size: pack.size });
const Size = ({ size }) => size || "unique";

export async function view() {
  const { data } = await axiosInstance.get("/api/pack");
  const shown = _jsx(Size, { ...toCell(data.pack) });
  const cell = toCell(data.pack);
  return [shown, cell.size];
}
