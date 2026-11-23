/**
 * Side-effect module: registers Dev B + Dev C routers with the platform app.
 * Import this once before calling createApp() so the routes are present.
 * helpers.ts imports it; server.ts also calls mountModule directly.
 */
import { mountModule } from './platform/app.js';
import { assetsRouter } from './modules/assets/routes.js';
import { valuationRouter } from './modules/valuation/routes.js';
import { taggingRouter } from './modules/tagging/routes.js';
import { inventoryRouter } from './modules/inventory/routes.js';
import { projectsRouter } from './modules/projects/routes.js';
import { financeRouter } from './modules/finance_registers/routes.js';
import { legalRouter } from './modules/legal_registers/routes.js';

mountModule('/assets', assetsRouter);
mountModule('/valuation', valuationRouter);
mountModule('/tagging', taggingRouter);
mountModule('/inventory', inventoryRouter);
mountModule('/projects', projectsRouter);
mountModule('/finance', financeRouter);
mountModule('/legal', legalRouter);
