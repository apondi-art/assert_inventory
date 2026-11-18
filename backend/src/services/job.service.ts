import { NotificationService } from './notification.service.js';

export const JobService = {
  start() {
    console.log('Job Service started (Daily checks scheduled)');
    
    // Simple: run check immediately on start, then every 24h
    this.runChecks();
    
    const ONE_DAY_MS = 24 * 60 * 60 * 1000;
    setInterval(() => {
      this.runChecks();
    }, ONE_DAY_MS);
  },

  async runChecks() {
    console.log('Running daily background checks...');
    try {
      await NotificationService.checkDelayedProjects();
      await NotificationService.checkStagnantRequisitions();
      console.log('Daily checks completed.');
    } catch (err) {
      console.error('Job Service error during daily checks:', err);
    }
  }
};
