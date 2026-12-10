import app from './app';
import { initDatabase } from './infrastructure/database/connection';
import { seedInitialData } from './infrastructure/database/seed';

const PORT = process.env.PORT || 3000;

// Database Setup & Server Startup
try {
  initDatabase();
  seedInitialData();

  app.listen(PORT, () => {
    console.log(`\n==================================================`);
    console.log(`🛋️ Aura Living Factory ERP Server Started!`);
    console.log(`🌐 Server Port: ${PORT}`);
    console.log(`==================================================\n`);
  });
} catch (error) {
  console.error('❌ Failed to start server:', error);
  process.exit(1);
}