import "dotenv/config";
import app from "./app.js";
import { initDatabase } from "./db/index.js";
import { seedIfEmpty } from "./db/seed.js";

const PORT = process.env.PORT || 5050;

async function bootstrap() {
  try {
    const dbInfo = await initDatabase();
    await seedIfEmpty();

    app.listen(PORT, () => {
      console.log(`
========================================
        NAGARSEVA BACKEND ACTIVE
========================================
Port       : ${PORT}
API        : http://localhost:${PORT}
Health     : http://localhost:${PORT}/api/health
Database   : ${dbInfo.dialect.toUpperCase()}
========================================
      `);
    });
  } catch (err) {
    console.error("Failed to start NagarSeva backend:", err);
    process.exit(1);
  }
}

bootstrap();
