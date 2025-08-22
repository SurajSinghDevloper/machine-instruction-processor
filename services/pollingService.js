const cron = require('node-cron');
const instructionService = require('./instructionService');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const { delay } = require('../utils/helpers');

class PollingService {
    constructor() {
        this.isProcessing = false;
        this.cronJob = null;
        this.consecutiveErrors = 0;
        this.maxConsecutiveErrors = 10;
        this.retryDelay = 5000; // 5 seconds initial delay
        this.maxRetryDelay = 300000; // 5 minutes max delay
    }

    start() {
        // Validate environment variables
        const requiredEnvVars = ['INSTRUCTION_API_URL', 'MONGODB_URI'];
        const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
        
        if (missingVars.length > 0) {
            throw new Error(`Missing required environment variables: ${missingVars.join(', ')}`);
        }

        logger.info(`Starting polling service with interval: ${constants.POLLING_INTERVAL}`);
        logger.info(`Polling target: ${constants.INSTRUCTION_API_URL}`);
        logger.info(`MongoDB URI: ${constants.MONGODB_URI}`);

        this.cronJob = cron.schedule(constants.POLLING_INTERVAL, async () => {
            await this.executePollingCycle();
        });

        logger.info('Polling service started successfully');
    }

    async executePollingCycle() {
        if (this.isProcessing) {
            logger.debug('Previous polling still in progress, skipping');
            return;
        }

        this.isProcessing = true;
        try {
            await this.pollInstructions();
            this.consecutiveErrors = 0; // Reset on success
            this.retryDelay = 5000; // Reset retry delay on success
            logger.debug('Polling cycle completed successfully');
        } catch (error) {
            this.consecutiveErrors++;
            logger.error(`Error in polling cycle (${this.consecutiveErrors}/${this.maxConsecutiveErrors}):`, error.message);

            // Special handling for DNS errors
            if (error.message.includes('Cannot resolve hostname') || error.code === 'ENOTFOUND') {
                logger.error(`DNS error - retrying in ${this.retryDelay / 1000} seconds`);
                await delay(this.retryDelay);
                this.retryDelay = Math.min(this.retryDelay * 2, this.maxRetryDelay);
            }

            // Handle rate limiting
            if (error.response && error.response.status === 429) {
                const retryAfter = error.response.headers['retry-after'] || 60;
                logger.warn(`Rate limited - retrying after ${retryAfter} seconds`);
                await delay(retryAfter * 1000);
            }

            // If too many consecutive errors, stop polling
            if (this.consecutiveErrors >= this.maxConsecutiveErrors) {
                logger.error('Too many consecutive errors, stopping polling service');
                this.stop();
            }
        } finally {
            this.isProcessing = false;
        }
    }

    async pollInstructions() {
        try {
            logger.debug('Polling for new instructions');
            logger.debug(`Polling URL: ${constants.INSTRUCTION_API_URL}`);
            
            const instruction = await instructionService.fetchLatestInstruction();

            if (instruction) {
                logger.info(`Found new instruction: ${instruction.instructionId}`);
                await instructionService.processInstruction(instruction);
                logger.info(`Instruction ${instruction.instructionId} processed successfully`);
            } else {
                logger.debug('No new instructions found');
            }
        } catch (error) {
            logger.error('Error in pollInstructions:', error.message);
            throw error; // Re-throw for error counting
        }
    }

    stop() {
        if (this.cronJob) {
            this.cronJob.stop();
            logger.info('Polling service stopped');
        }
    }

    restart() {
        this.stop();
        this.consecutiveErrors = 0;
        this.retryDelay = 5000;
        this.start();
        logger.info('Polling service restarted');
    }

    getStatus() {
        return {
            isRunning: this.cronJob && this.cronJob.getStatus() === 'started',
            isProcessing: this.isProcessing,
            consecutiveErrors: this.consecutiveErrors,
            retryDelay: this.retryDelay,
            nextScheduled: this.cronJob ? this.cronJob.nextDate().toISOString() : null,
            pollingInterval: constants.POLLING_INTERVAL,
            targetUrl: constants.INSTRUCTION_API_URL
        };
    }

    // Manual trigger for testing
    async manualPoll() {
        if (this.isProcessing) {
            throw new Error('Already processing instructions');
        }

        this.isProcessing = true;
        try {
            await this.pollInstructions();
            return { 
                success: true, 
                message: 'Manual poll completed successfully',
                consecutiveErrors: this.consecutiveErrors
            };
        } catch (error) {
            this.consecutiveErrors++;
            throw error;
        } finally {
            this.isProcessing = false;
        }
    }
}

module.exports = new PollingService();