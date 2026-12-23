// Demo API with deliberate mismatches. SHOP_V2=1 simulates a later API change (see the README).
import express from "express";

const v2 = process.env.SHOP_V2 === "1";
const app = express();
app.use(express.json());

const products = [
  { id: 1, name: "Desk lamp", unitPrice: 29, category: "Home" },
  { id: 2, name: "Notebook", unitPrice: 6, category: "Office" },
];
const orders = [
  { id: 101, customer: { full_name: "Ada Martin" }, status: "PAID", total: 58 },
  { id: 102, customer: { full_name: "Leo Costa" }, status: "PENDING", total: 12 },
];

app.get("/api/products", (req, res) => {
  res.json(products.map(({ category, ...p }) => (v2 ? { ...p, family: category } : { ...p, category })));
});
app.get("/api/orders", (req, res) => { res.json({ orders }); });
// Fake hash: the point is that it should never reach the browser.
app.get("/api/me", (req, res) => { res.json({ name: "Sam", password: `$2b$10$${"x".repeat(53)}` }); });
app.post("/api/customers", (req, res) => {
  const { full_name, email } = req.body;
  res.status(201).json({ id: 1, full_name: full_name ?? null, email });
});

app.listen(4100, "127.0.0.1", () => console.log(`Shop API ${v2 ? "v2" : "v1"}: http://localhost:4100`));
