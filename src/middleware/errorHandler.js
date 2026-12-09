function errorHandler(err, req, res, next) {
  console.error(err.cause || err);

  if (res.headersSent) {
    return next(err);
  }

  const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600
    ? err.status
    : 500;
  const message = status === 500
    ? 'Something went wrong'
    : (err.publicMessage || 'Request could not be processed');

  res.status(status).json({ error: message });
}

module.exports = errorHandler;
