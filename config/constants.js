module.exports = {
    INSTRUCTION_TYPES: {
        ADD_USER: 'ADD_USER',
        UPDATE_USER: 'UPDATE_USER',
        DELETE_USER: 'DELETE_USER'
    },
    SOAP_OPERATIONS: {
        ADD_EMPLOYEE: 'AddEmployee',
        DELETE_USER: 'DeleteUser'
    },
    POLLING_INTERVAL: process.env.POLLING_INTERVAL || '*/1 * * * *',
    SOAP_CREDENTIALS: {
        UserName: 'pdfitness',
        UserPassword: 'pdFitness@2025',
        APIKey: '11',
        CommandId: '1'
    }
};