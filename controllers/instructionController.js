const instructionService = require('../services/instructionService');
const pollingService = require('../services/pollingService');
const logger = require('../utils/logger');

exports.processInstruction = async (req, res) => {
    try {
        const { instructionId, user, machineNo, instructions } = req.body;

        if (!instructionId || !user || !machineNo || !instructions) {
            return res.status(400).json({
                success: false,
                error: 'Missing required fields: instructionId, user, machineNo, instructions'
            });
        }

        const result = await instructionService.processInstruction(req.body);

        if (result.skipped) {
            return res.status(200).json({
                success: true,
                message: 'Instruction already processed',
                data: result.record
            });
        }

        if (result.success) {
            return res.status(200).json({
                success: true,
                message: 'Instruction processed successfully',
                data: result.record
            });
        } else {
            return res.status(500).json({
                success: false,
                error: result.error,
                data: result.record
            });
        }
    } catch (error) {
        logger.error('Error in processInstruction controller:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

exports.manualPoll = async (req, res) => {
    try {
        const result = await pollingService.manualPoll();
        res.json({
            success: true,
            message: result.message
        });
    } catch (error) {
        logger.error('Error in manualPoll controller:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

exports.getProcessedInstructions = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;

        const result = await instructionService.getProcessedInstructions(page, limit);

        res.json({
            success: true,
            data: result
        });
    } catch (error) {
        logger.error('Error in getProcessedInstructions controller:', error);
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
};

exports.healthCheck = (req, res) => {
    res.json({
        success: true,
        message: 'Service is running',
        timestamp: new Date().toISOString()
    });
};