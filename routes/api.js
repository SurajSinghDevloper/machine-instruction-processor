const express = require('express');
const router = express.Router();
const instructionController = require('../controllers/instructionController');

// Health check endpoint
router.get('/health', instructionController.healthCheck);

// Manual polling trigger
router.post('/poll', instructionController.manualPoll);

// Process a specific instruction
router.post('/process', instructionController.processInstruction);

// Get processed instructions with pagination
router.get('/processed', instructionController.getProcessedInstructions);

module.exports = router;