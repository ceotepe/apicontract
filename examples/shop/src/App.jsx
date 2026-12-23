import axios from "axios";
import { useEffect, useState } from "react";

// Each block below reads the API slightly wrong, on purpose.
export default function App() {
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [me, setMe] = useState(null);
  const [visits, setVisits] = useState("unavailable");
  const [form, setForm] = useState({ fullName: "Nina Roy", email: "nina@example.com" });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    axios.get("/api/products").then(({ data }) => setProducts(data));
    axios.get("/api/orders").then(({ data }) => setOrders(data.orders));
    axios.get("/api/me").then(({ data }) => setMe(data));
    axios.get("/api/stats").then(({ data }) => setVisits(data.visits)).catch(() => {});
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    await axios.post("/api/customers", form);
    setSaved(true);
  };

  return (
    <main>
      <header>
        <h1>Shop</h1>
        <p>Hello {me?.name} · Visits: {visits}</p>
      </header>

      <section>
        <h2>Products</h2>
        <table>
          <thead><tr><th>Name</th><th>Category</th><th>Price with tax</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id}><td>{p.name}</td><td>{p.category ?? "—"}</td><td>€{String(p.price * 1.2)}</td></tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>Orders</h2>
        <table>
          <thead><tr><th>Customer</th><th>Total</th><th>Status</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td>{`${o.customer.fullName}`}</td>
                <td>€{o.total}</td>
                <td>{o.status === "paid" ? "Paid" : "Waiting for payment"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section>
        <h2>New customer</h2>
        <form onSubmit={submit}>
          <input aria-label="Full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          <input aria-label="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <button type="submit">Save</button>
          {saved && <span role="status">Saved!</span>}
        </form>
      </section>
    </main>
  );
}
