const audit = require('../db/audit');

async function list(req, res) {
  const entries = await audit.list(req.valid.query.limit);
  res.status(200).json(entries);
}

module.exports = { list };
