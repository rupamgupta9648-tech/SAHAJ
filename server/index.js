import 'dotenv/config';
import { createServer } from 'node:http';
import { createApp } from './app.js';

const port = Number(process.env.PORT || 8080);
const server = createServer(createApp());

server.listen(port, () => {
  console.log(`SAHAJ server listening at http://localhost:${port}`);
});
