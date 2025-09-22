module.exports = {
    INSTRUCTION_TYPES: {
        ADD_USER: "ADD_USER",
        BLOCK_USER: "BLOCK_USER",
        UNBLOCK_USER: "UNBLOCK_USER",
        UPDATE_USER: "UPDATE_USER",
        DELETE_USER: "DELETE_USER",
    },
    // In your constants.js file
    SOAP_OPERATIONS: {
        ADD_EMPLOYEE: "ADD_EMPLOYEE",
        DELETE_USER: "DELETE_USER",
        BLOCK_USER: "BLOCK_USER",
        UNBLOCK_USER: "UNBLOCK_USER",
    },
    POLLING_INTERVAL: process.env.POLLING_INTERVAL || "*/1 * * * *",
    SOAP_CREDENTIALS: {
        UserName: process.env.SOAP_USERNAME || "pdfitness",
        UserPassword: process.env.SOAP_PASSWORD || "pdFitness@2025",
        APIKey: process.env.SOAP_API_KEY || "11",
        CommandId: "1",
    },
    // Add the MACHINE_SERIALS array here
    MACHINE_SERIALS: [
        "NFZ8251100076",
        "NFZ8251100012",
        // Add more serial numbers as needed
    ],
    SOAP_ENDPOINTS: {
        BASE_URL: process.env.SOAP_BASE_URL || "http://localhost:8181/iclock/WebAPIService.asmx",
        ADD_EMPLOYEE: "AddEmployee",
        DELETE_USER: "DeleteUser",
        BLOCK_UNBLOCK_USER: "BlockUnblockUser",
    },
}
