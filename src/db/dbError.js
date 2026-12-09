const { httpError } = require('../middleware/httpError');

function mapDbError(err, messages = {}) {
  if (!err || !err.code) {
    return err;
  }
  if (err.code === '23P01') {
    return httpError(409, messages.overlap || 'This room is already booked for those dates.');
  }
  if (err.code === '23505') {
    return httpError(409, messages.unique || 'That value is already in use.');
  }
  if (err.code === '23503') {
    return httpError(409, messages.foreign || 'That record is still in use.');
  }
  if (err.code === '23514') {
    return httpError(400, messages.check || 'The submitted values are not valid.');
  }
  return err;
}

module.exports = { mapDbError };
