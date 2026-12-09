const http = require('http');
const app = require('./app');
const live = require('./live');
const housekeeping = require('./housekeeping');

const port = Number(process.env.PORT) || 8080;
const server = http.createServer(app);
live.attach(server, app.locals.allowedOrigin);

server.listen(port, () => {
  console.log(`StayEase listening on port ${port}`);
  housekeeping.start();
});
