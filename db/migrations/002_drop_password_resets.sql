-- The forgot-password feature was removed, so its token table is no longer used.
-- Safe to run more than once. Only stored reset tokens are dropped.
DROP TABLE IF EXISTS password_resets;
