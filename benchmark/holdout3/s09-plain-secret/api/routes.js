import express from "express";

export function createRouter() {
  const router = express.Router();
  router.get("/api/settings", async (req, res) => {
    return res.status(200).json({"settings": {"lang": "fr", "mail": {"host": "smtp.test", "smtpPassword": "motdepasse-de-test"}}});
  });
  return router;
}
