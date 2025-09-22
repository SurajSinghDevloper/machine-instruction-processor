const axios = require("axios")
const ProcessedInstruction = require("../models/ProcessedInstruction")
const soapService = require("./soapService")
const logger = require("../utils/logger")
const constants = require("../config/constants")
const { validateInstruction, delay } = require("../utils/helpers")

class InstructionService {
    constructor() {
        this.apiUrl = process.env.INSTRUCTION_API_URL || "http://69.197.164.192:7114/api/machineInstructions/latest"
        this.completionApiUrl =
            process.env.COMPLETION_API_URL || "https://pdfitness.in/server/api/v1/gym/gym_pdfitness/machineInstruction"
        this.retryCount = 0
        this.maxRetries = 3
        this.retryDelay = 5000 // 5 seconds
    }

    async fetchLatestInstructions() {
        try {
            logger.debug("Fetching latest instructions from API: " + this.apiUrl)
            const response = await axios.get(this.apiUrl, {
                timeout: 10000,
                headers: {
                    "x-api-key": process.env.INSTRUCTION_API_KEY || "pdfitness_api_key_2025",
                },
                validateStatus: (status) => status >= 200 && status < 500,
            })

            if (!response.data) {
                logger.error("No data in API response")
                return []
            }
            if (!response.data.success) {
                logger.error("API response unsuccessful: " + JSON.stringify(response.data))
                return []
            }
            if (!response.data.data) {
                logger.error("API response missing data field")
                return []
            }

            this.retryCount = 0
            logger.info(`Fetched ${response.data.data.length} instructions`)
            return response.data.data
        } catch (error) {
            this.retryCount++
            if (error.code === "ENOTFOUND") {
                logger.error(`DNS resolution failed for: ${error.hostname}`)
                if (this.retryCount >= this.maxRetries) {
                    logger.error(`DNS resolution failed after ${this.maxRetries} attempts`)
                    throw new Error(`Cannot resolve hostname: ${error.hostname}. Please check your network configuration.`)
                }
                logger.warn(
                    `Retrying DNS resolution in ${this.retryDelay / 1000} seconds (attempt ${this.retryCount}/${this.maxRetries})`,
                )
                await delay(this.retryDelay)
                return this.fetchLatestInstructions()
            }
            logger.error("Error fetching instructions:", error.message)
            return [] // Return empty array instead of throwing
        }
    }

    async processInstructions(instructions) {
        if (!Array.isArray(instructions)) {
            logger.error("Instructions must be an array")
            return { success: false, error: "Instructions must be an array" }
        }

        if (instructions.length === 0) {
            logger.info("No instructions to process")
            return { success: true, totalProcessed: 0, successCount: 0, failureCount: 0, results: [] }
        }

        const results = []
        logger.info(`Processing ${instructions.length} instructions`)

        for (const instruction of instructions) {
            try {
                const result = await this.processInstruction(instruction)
                results.push({
                    instructionId: instruction.instructionId,
                    ...result,
                })
            } catch (error) {
                logger.error(`Failed to process instruction ${instruction.instructionId}:`, error.message)
                results.push({
                    instructionId: instruction.instructionId,
                    success: false,
                    error: error.message,
                })
            }
        }

        const successCount = results.filter((r) => r.success).length
        const failureCount = results.length - successCount

        logger.info(`Processed ${results.length} instructions: ${successCount} successful, ${failureCount} failed`)

        return {
            success: successCount > 0,
            totalProcessed: results.length,
            successCount,
            failureCount,
            results,
        }
    }

    async processInstruction(instruction) {
        let processedRecord = null

        try {
            // Validate instruction
            validateInstruction(instruction)

            // Check if already processed
            const existing = await ProcessedInstruction.findOne({
                instructionId: instruction.instructionId,
            })
            if (existing) {
                logger.info(`Instruction ${instruction.instructionId} already processed, skipping`)
                return { skipped: true, record: existing }
            }

            // Create processing record
            processedRecord = await ProcessedInstruction.create({
                instructionId: instruction.instructionId,
                user: instruction.user,
                machineNo: constants.MACHINE_SERIALS.join(","),
                instructionType: instruction.instructions,
                status: "PROCESSING",
            })

            // Build SOAP payload
            const soapData = {
                EmployeeCode: instruction.user.membershipId,
                EmployeeName: instruction.user.name,
                CardNumber: instruction.user.cardNumber || "",
            }

            logger.debug("SOAP DATA from instruction service => " + JSON.stringify(soapData))

            // Process based on instruction type for ALL serial numbers
            let soapResponses
            switch (instruction.instructions) {
                case constants.INSTRUCTION_TYPES.ADD_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.DELETE_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.DELETE_USER,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.UPDATE_USER:
                    logger.warn("UPDATE_USER operation using ADD template - adjust if API supports dedicated update")
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.BLOCK_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.BLOCK_USER,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.UNBLOCK_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.UNBLOCK_USER,
                        soapData,
                    )
                    break
                default:
                    logger.error(`Unknown instruction type: ${instruction.instructions}`)
                    throw new Error(`Unknown instruction type: ${instruction.instructions}`)
            }

            // Check if all requests were successful
            const allSuccessful = soapResponses.every((response) => response.success)
            const someSuccessful = soapResponses.some((response) => response.success)

            // Update record based on schema enum values
            if (allSuccessful) {
                processedRecord.status = "COMPLETED"
            } else {
                processedRecord.status = "FAILED"
            }

            processedRecord.soapResponse = soapResponses
            await processedRecord.save()

            if (allSuccessful) {
                logger.info(`Successfully processed instruction ${instruction.instructionId} for all serial numbers`)
                console.log("SAVED INSTRUCTION ====> ", instruction)
                const completionResult = await this.markInstructionCompleted(instruction.instructionId, instruction._id)
                if (!completionResult.success) {
                    logger.warn(`Failed to mark instruction ${instruction.instructionId} as completed: ${completionResult.error}`)
                }

                return { success: true, record: processedRecord, completionApiCalled: completionResult.success }
            } else {
                const failedSerials = soapResponses
                    .filter((response) => !response.success)
                    .map((response) => response.serialNumber)

                const successSerials = soapResponses
                    .filter((response) => response.success)
                    .map((response) => response.serialNumber)

                if (successSerials.length > 0) {
                    logger.warn(
                        `Partially processed instruction ${instruction.instructionId}. Success for: ${successSerials.join(", ")}, Failed for: ${failedSerials.join(", ")}`,
                    )
                    return {
                        success: false,
                        partial: true,
                        error: `Partially processed. Success: ${successSerials.join(", ")}, Failed: ${failedSerials.join(", ")}`,
                        record: processedRecord,
                    }
                } else {
                    logger.error(
                        `Completely failed instruction ${instruction.instructionId}. Failed for all serials: ${failedSerials.join(", ")}`,
                    )
                    return {
                        success: false,
                        partial: false,
                        error: `Failed for all serials: ${failedSerials.join(", ")}`,
                        record: processedRecord,
                    }
                }
            }
        } catch (error) {
            logger.error(`Failed to process instruction: ${error.message}`)
            if (processedRecord) {
                processedRecord.status = "FAILED"
                processedRecord.error = error.message
                await processedRecord.save()
            }
            return { success: false, error: error.message, record: processedRecord }
        }
    }

    async getProcessedInstructions(page = 1, limit = 10) {
        try {
            const skip = (page - 1) * limit
            const instructions = await ProcessedInstruction.find().sort({ createdAt: -1 }).skip(skip).limit(limit)

            const total = await ProcessedInstruction.countDocuments()

            return {
                instructions,
                pagination: {
                    page,
                    limit,
                    total,
                    pages: Math.ceil(total / limit),
                },
            }
        } catch (error) {
            logger.error("Error fetching processed instructions:", error)
            throw error
        }
    }

    async getInstructionStatus(instructionId) {
        try {
            const instruction = await ProcessedInstruction.findOne({ instructionId })
            if (!instruction) {
                return { found: false, message: "Instruction not found" }
            }

            return {
                found: true,
                instruction: instruction,
                status: instruction.status,
            }
        } catch (error) {
            logger.error("Error fetching instruction status:", error)
            throw error
        }
    }

    async retryFailedInstruction(instructionId) {
        try {
            const instruction = await ProcessedInstruction.findOne({ instructionId })
            if (!instruction) {
                throw new Error("Instruction not found")
            }

            if (instruction.status !== "FAILED") {
                throw new Error("Only failed instructions can be retried")
            }

            // Build SOAP payload
            const soapData = {
                EmployeeCode: instruction.user.membershipId,
                EmployeeName: instruction.user.name,
                CardNumber: instruction.user.cardNumber || "",
            }

            let soapResponses
            switch (instruction.instructionType) {
                case constants.INSTRUCTION_TYPES.ADD_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.DELETE_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.DELETE_USER,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.UPDATE_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.BLOCK_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.BLOCK_USER,
                        soapData,
                    )
                    break
                case constants.INSTRUCTION_TYPES.UNBLOCK_USER:
                    soapResponses = await soapService.makeSoapRequestsForAllSerials(
                        constants.SOAP_OPERATIONS.UNBLOCK_USER,
                        soapData,
                    )
                    break
            }

            // Check if all requests were successful
            const allSuccessful = soapResponses.every((response) => response.success)

            // Update record
            instruction.status = allSuccessful ? "COMPLETED" : "FAILED"
            instruction.soapResponse = soapResponses
            instruction.retryCount = (instruction.retryCount || 0) + 1
            instruction.lastRetryAt = new Date()
            await instruction.save()

            return {
                success: allSuccessful,
                instruction: instruction,
                responses: soapResponses,
            }
        } catch (error) {
            logger.error("Error retrying instruction:", error)
            throw error
        }
    }

    async getStatistics() {
        try {
            const stats = await ProcessedInstruction.aggregate([
                {
                    $group: {
                        _id: "$status",
                        count: { $sum: 1 },
                    },
                },
            ])

            const total = await ProcessedInstruction.countDocuments()
            const successCount = stats.find((s) => s._id === "COMPLETED")?.count || 0
            const failureCount = stats.find((s) => s._id === "FAILED")?.count || 0

            return {
                total,
                completed: successCount,
                failed: failureCount,
                processing: stats.find((s) => s._id === "PROCESSING")?.count || 0,
                pending: stats.find((s) => s._id === "PENDING")?.count || 0,
                successRate: total > 0 ? ((successCount / total) * 100).toFixed(2) : 0,
            }
        } catch (error) {
            logger.error("Error fetching statistics:", error)
            throw error
        }
    }

    async markInstructionCompleted(instructionId, id) {
        try {
            logger.debug(`Marking instruction ${instructionId} as completed`)
            logger.debug(`FORMING URL====> ${this.completionApiUrl}/${id}`) // Changed to debug
            const response = await axios.post(
                `${this.completionApiUrl}/${id}`,
                {},
                {
                    timeout: 10000,
                    headers: {
                        "Content-Type": "application/json",
                    },
                    validateStatus: (status) => status >= 200 && status < 500,
                },
            )
            console.log("Response Come from server ===> ", response)
            if (response.status >= 200 && response.status < 300) {
                logger.info(`Successfully marked instruction ${instructionId} as completed`)
                return { success: true, response: response.data }
            } else {
                logger.error(`Failed to mark instruction ${instructionId} as completed: ${response.status}`)
                return { success: false, error: `HTTP ${response.status}` }
            }
        } catch (error) {
            logger.error(`Error marking instruction ${instructionId} as completed:`, error.message)
            return { success: false, error: error.message }
        }
    }
}

module.exports = new InstructionService()
