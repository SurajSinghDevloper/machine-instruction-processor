const validateInstruction = (instruction) => {
    if (!instruction) {
        throw new Error("Instruction is required")
    }

    if (!instruction.instructionId) {
        throw new Error("Instruction ID is required")
    }

    if (!instruction.user) {
        throw new Error("User information is required")
    }

    if (!instruction.user.membershipId) {
        throw new Error("User membership ID is required")
    }

    if (!instruction.user.name) {
        throw new Error("User name is required")
    }

    if (!instruction.instructions) {
        throw new Error("Instruction type is required")
    }

    return true
}

const delay = (ms) => {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

module.exports = {
    validateInstruction,
    delay,
}
