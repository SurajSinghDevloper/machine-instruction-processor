const mongoose = require("mongoose")

const processedInstructionSchema = new mongoose.Schema(
    {
        instructionId: {
            type: String,
            required: true,
            unique: true,
        },
        user: {
            name: { type: String, required: true },
            membershipId: { type: String, required: true },
        },
        machineNo: { type: String, required: true },
        instructionType: {
            type: String,
            enum: ["ADD_USER", "UPDATE_USER", "BLOCK_USER", "UNBLOCK_USER", "DELETE_USER"],
            required: true,
        },
        processedAt: { type: Date, default: Date.now },
        status: {
            type: String,
            enum: ["PENDING", "PROCESSING", "COMPLETED", "FAILED"],
            default: "PENDING",
        },
        soapResponse: { type: mongoose.Schema.Types.Mixed },
        error: { type: String },
    },
    {
        timestamps: true,
    },
)

// Index for faster queries
processedInstructionSchema.index({ instructionId: 1 })
processedInstructionSchema.index({ status: 1 })
processedInstructionSchema.index({ createdAt: 1 })

module.exports = mongoose.model("ProcessedInstruction", processedInstructionSchema)
