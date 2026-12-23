import axiosInstance from "../../../http.js";

const money = (value, symbol) => `${Math.round(value)} ${symbol}`;

export async function view() {
  const { data } = await axiosInstance.get("/api/stats");
  const { week, topSellers, currency } = data;
  const best = Math.max(...week.days.map((d) => d.total));
  return [
    money(week.income - week.outflow, currency.symbol),
    ...week.days.map((d) => `${new Date(d.day).toISOString().slice(0, 10)} ${Math.round((d.total / best) * 100)}%`),
    ...topSellers.map((s) => `${s.firstName} ${s.lastName ?? ""}`.trim() + ` ${s.salesCount}`),
  ];
}
