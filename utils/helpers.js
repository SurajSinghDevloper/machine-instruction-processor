const logger = require('./logger');

function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function validateInstruction(instruction) {
    if (!instruction || !instruction.instructionId) {
        throw new Error('Invalid instruction: missing instructionId');
    }

    if (!instruction.user || !instruction.user.membershipId) {
        throw new Error('Invalid instruction: missing user membershipId');
    }

    if (!instruction.machineNo) {
        throw new Error('Invalid instruction: missing machineNo');
    }

    return true;
}




/**
 * Delay execution for specified milliseconds
 * @param {number} ms Milliseconds to delay
 * @returns {Promise} Promise that resolves after delay
 */
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Exponential backoff delay calculator
 * @param {number} attempt Current attempt number
 * @param {number} baseDelay Base delay in ms
 * @param {number} maxDelay Maximum delay in ms
 * @returns {number} Calculated delay
 */
function exponentialBackoff(attempt, baseDelay = 1000, maxDelay = 30000) {
    const delay = Math.min(maxDelay, baseDelay * Math.pow(2, attempt));
    return delay;
}

/**
 * Validate URL format
 * @param {string} url URL to validate
 * @returns {boolean} True if valid URL
 */
function isValidUrl(url) {
    try {
        new URL(url);
        return true;
    } catch (error) {
        return false;
    }
}

module.exports = {
    delay,
    validateInstruction,
        delay,
    exponentialBackoff,
    isValidUrl
};