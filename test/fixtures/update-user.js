export const updateUser = (req, res) => {
  const { ...inputs } = req.body;
  res.json({ got: inputs.first_name ?? null });
};
