const axios = require('axios');
const ProcessedInstruction = require('../models/ProcessedInstruction');
const soapService = require('./soapService');
const logger = require('../utils/logger');
const constants = require('../config/constants');
const { validateInstruction, delay } = require('../utils/helpers');

// Device serial mapping (extend here if more devices are added)
const MACHINE_SERIALS = {
    "MACHINE_001": 'NFZ8251100076', // Device 1 serial
    // 2: 'ANOTHER_SERIAL', // Example for second device
};

class InstructionService {
    constructor() {
        this.apiUrl = process.env.INSTRUCTION_API_URL || 'http://69.197.164.192:7114/api/machineInstructions/latest';
        this.retryCount = 0;
        this.maxRetries = 3;
        this.retryDelay = 5000; // 5 seconds
    }

    async fetchLatestInstruction() {
        try {
            logger.debug('Fetching latest instruction from API: ' + this.apiUrl);
            const response = await axios.get(this.apiUrl, {
                timeout: 10000,
                headers: {
                    'x-api-key': process.env.INSTRUCTION_API_KEY || 'pdfitness_api_key_2025'
                },
                validateStatus: function (status) {
                    return status >= 200 && status < 500;
                }
            });

            if (!response.data) {
                logger.error('No data in API response');
                return null;
            }
            if (!response.data.success) {
                logger.error('API response unsuccessful: ' + JSON.stringify(response.data));
                return null;
            }
            if (!response.data.data) {
                logger.error('API response missing data field');
                return null;
            }
            this.retryCount = 0;
            return response.data.data;
        } catch (error) {
            this.retryCount++;
            if (error.code === 'ENOTFOUND') {
                logger.error(`DNS resolution failed for: ${error.hostname}`);
                if (this.retryCount >= this.maxRetries) {
                    logger.error(`DNS resolution failed after ${this.maxRetries} attempts`);
                    throw new Error(`Cannot resolve hostname: ${error.hostname}. Please check your network configuration.`);
                }
                logger.warn(`Retrying DNS resolution in ${this.retryDelay / 1000} seconds (attempt ${this.retryCount}/${this.maxRetries})`);
                await delay(this.retryDelay);
                return this.fetchLatestInstruction();
            }
            logger.error('Error fetching instructions:', error.message);
            throw error;
        }
    }

    async processInstruction(instruction) {
        let processedRecord = null;

        try {
            // Validate instruction
            if (!instruction) {
                throw new Error('No instruction provided');
            }
            if (!instruction.instructionId) {
                throw new Error('Instruction missing instructionId');
            }
            if (!instruction.user || !instruction.user.membershipId || !instruction.user.name) {
                throw new Error('Instruction missing user information');
            }
            validateInstruction(instruction);

            // Check if already processed
            const existing = await ProcessedInstruction.findOne({
                instructionId: instruction.instructionId
            });
            if (existing) {
                logger.info(`Instruction ${instruction.instructionId} already processed, skipping`);
                return { skipped: true, record: existing };
            }

            // Map machineNo → actual serial number
            const serialNumber = MACHINE_SERIALS[instruction.machineNo] || instruction.machineNo || '';

            // Create processing record
            processedRecord = await ProcessedInstruction.create({
                instructionId: instruction.instructionId,
                user: instruction.user,
                machineNo: serialNumber,
                instructionType: instruction.instructions,
                status: 'PROCESSING'
            });

            // Build SOAP payload
            const soapData = {
                EmployeeCode: instruction.user.membershipId,
                EmployeeName: instruction.user.name,
                CardNumber: instruction.user.cardNumber || '',
                SerialNumber: serialNumber
            };

            logger.debug("SOAP DATA from instruction service => " + JSON.stringify(soapData));

            // Process based on instruction type
            let soapResponse;
            switch (instruction.instructions) {
                case constants.INSTRUCTION_TYPES.ADD_USER:
                    soapResponse = await soapService.makeSoapRequest(
                        'http://localhost:8181/iclock/WebAPIService.asmx?op=AddEmployee',
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData
                    );
                    break;
                case constants.INSTRUCTION_TYPES.DELETE_USER:
                    soapResponse = await soapService.makeSoapRequest(
                        'http://localhost:8181/iclock/WebAPIService.asmx?op=DeleteUser',
                        constants.SOAP_OPERATIONS.DELETE_USER,
                        soapData
                    );
                    break;
                case constants.INSTRUCTION_TYPES.UPDATE_USER:
                    logger.warn('UPDATE_USER operation using ADD template - adjust if API supports dedicated update');
                    soapResponse = await soapService.makeSoapRequest(
                        'http://localhost:8181/iclock/WebAPIService.asmx?op=AddEmployee',
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData
                    );
                    break;
                default:
                    logger.error(`Unknown instruction type: ${instruction.instructions}`);
                    throw new Error(`Unknown instruction type: ${instruction.instructions}`);
            }

            // Update record as completed
            processedRecord.status = 'COMPLETED';
            processedRecord.soapResponse = soapResponse;
            await processedRecord.save();

            logger.info(`Successfully processed instruction ${instruction.instructionId}`);
            return { success: true, record: processedRecord };

        } catch (error) {
            logger.error(`Failed to process instruction: ${error.message}`);
            if (processedRecord) {
                processedRecord.status = 'FAILED';
                processedRecord.error = error.message;
                await processedRecord.save();
            }
            return { success: false, error: error.message, record: processedRecord };
        }
    }

    async getProcessedInstructions(page = 1, limit = 10) {
        try {
            const skip = (page - 1) * limit;
            const instructions = await ProcessedInstruction.find()
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await ProcessedInstruction.countDocuments();

            return {
                instructions,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit)
                }
            };
        } catch (error) {
            logger.error('Error fetching processed instructions:', error);
            throw error;
        }
    }
}

module.exports = new InstructionService();
