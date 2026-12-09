const { httpError } = require('./httpError');

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({
      body: req.body ?? {},
      query: req.query ?? {},
      params: req.params ?? {},
    });
    if (!result.success) {
      return next(httpError(400, result.error.issues[0].message));
    }
    req.valid = result.data;
    return next();
  };
}

module.exports = validate;
