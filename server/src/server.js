import app from './app.js';
import { assertConfig } from './config.js';

assertConfig();

const PORT = Number(process.env.PORT) || 4000;

app.listen(PORT, () => {
  console.log(`Krikbuzz Live server listening on http://localhost:${PORT}`);
});
