const axios = require("axios")
const logger = require("../utils/logger")
const constants = require("../config/constants")

class SoapService {
    constructor() {
        this.apiKey = process.env.SOAP_API_KEY || constants.SOAP_CREDENTIALS.APIKey
        this.userName = process.env.SOAP_USERNAME || constants.SOAP_CREDENTIALS.UserName
        this.userPassword = process.env.SOAP_PASSWORD || constants.SOAP_CREDENTIALS.UserPassword
        this.timeout = 30000 // 30 seconds
        this.baseUrl = constants.SOAP_ENDPOINTS.BASE_URL
    }

    generateCommandId() {
        return 1
    }

    buildSoapEnvelope(operation, data, serialNumber) {
        const commandId = this.generateCommandId()

        switch (operation) {
            case constants.SOAP_OPERATIONS.ADD_EMPLOYEE:
                return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <AddEmployee xmlns="http://tempuri.org/">
      <APIKey>${this.apiKey}</APIKey>
      <EmployeeCode>${data.EmployeeCode}</EmployeeCode>
      <EmployeeName>${data.EmployeeName}</EmployeeName>
      <CardNumber>${data.CardNumber || ""}</CardNumber>
      <SerialNumber>${serialNumber}</SerialNumber>
      <UserName>${this.userName}</UserName>
      <UserPassword>${this.userPassword}</UserPassword>
      <CommandId>${commandId}</CommandId>
    </AddEmployee>
  </soap:Body>
</soap:Envelope>`

            case constants.SOAP_OPERATIONS.DELETE_USER:
                return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <DeleteUser xmlns="http://tempuri.org/">
      <APIKey>${this.apiKey}</APIKey>
      <EmployeeCode>${data.EmployeeCode}</EmployeeCode>
      <SerialNumber>${serialNumber}</SerialNumber>
      <UserName>${this.userName}</UserName>
      <UserPassword>${this.userPassword}</UserPassword>
      <CommandId>${commandId}</CommandId>
    </DeleteUser>
  </soap:Body>
</soap:Envelope>`

            case constants.SOAP_OPERATIONS.BLOCK_USER:
                return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    <BlockUnblockUser xmlns="http://tempuri.org/">
      <APIKey>${this.apiKey}</APIKey>
      <EmployeeCode>${data.EmployeeCode}</EmployeeCode>
      <EmployeeName>${data.EmployeeName}</EmployeeName>
      <SerialNumber>${serialNumber}</SerialNumber>
      <IsBlock>true</IsBlock>
      <UserName>${this.userName}</UserName>
      <UserPassword>${this.userPassword}</UserPassword>
      <CommandId>${commandId}</CommandId>
    </BlockUnblockUser>
  </soap:Body>
</soap:Envelope>`

            case constants.SOAP_OPERATIONS.UNBLOCK_USER:
                return `<?xml version="1.0" encoding="utf-8"?>
<soap12:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap12="http://www.w3.org/2003/05/soap-envelope">
  <soap12:Body>
    <BlockUnblockUser xmlns="http://tempuri.org/">
      <APIKey>${this.apiKey}</APIKey>
      <EmployeeCode>${data.EmployeeCode}</EmployeeCode>
      <EmployeeName>${data.EmployeeName}</EmployeeName>
      <SerialNumber>${serialNumber}</SerialNumber>
      <IsBlock>false</IsBlock>
      <UserName>${this.userName}</UserName>
      <UserPassword>${this.userPassword}</UserPassword>
      <CommandId>${commandId}</CommandId>
    </BlockUnblockUser>
  </soap12:Body>
</soap12:Envelope>`

            default:
                throw new Error(`Unknown SOAP operation: ${operation}`)
        }
    }

    getEndpointUrl(operation) {
        switch (operation) {
            case constants.SOAP_OPERATIONS.ADD_EMPLOYEE:
                return `${this.baseUrl}?op=${constants.SOAP_ENDPOINTS.ADD_EMPLOYEE}`
            case constants.SOAP_OPERATIONS.DELETE_USER:
                return `${this.baseUrl}?op=${constants.SOAP_ENDPOINTS.DELETE_USER}`
            case constants.SOAP_OPERATIONS.BLOCK_USER:
            case constants.SOAP_OPERATIONS.UNBLOCK_USER:
                return `${this.baseUrl}?op=${constants.SOAP_ENDPOINTS.BLOCK_UNBLOCK_USER}`
            default:
                throw new Error(`Unknown operation: ${operation}`)
        }
    }

    async makeSoapRequest(operation, data, serialNumber) {
        try {
            const url = this.getEndpointUrl(operation)
            const soapEnvelope = this.buildSoapEnvelope(operation, data, serialNumber)

            logger.info(`Making SOAP request to ${url} for serial ${serialNumber}`)
            logger.info(`SOAP Envelope being sent:`)
            logger.info(soapEnvelope)

            // Determine content type based on SOAP version
            const contentType =
                operation === constants.SOAP_OPERATIONS.UNBLOCK_USER
                    ? "application/soap+xml; charset=utf-8"
                    : "text/xml; charset=utf-8"

            const response = await axios.post(url, soapEnvelope, {
                headers: {
                    "Content-Type": contentType,
                    SOAPAction: this.getSoapAction(operation),
                },
                timeout: this.timeout,
            })

            logger.info(`SOAP Response for ${serialNumber}: Status ${response.status}`)
            logger.info(`Response data: ${JSON.stringify(response.data)}`)

            return {
                success: true,
                serialNumber: serialNumber,
                response: response.data,
                status: response.status,
            }
        } catch (error) {
            logger.error(`SOAP request failed for serial ${serialNumber}:`)
            logger.error(`Error message: ${error.message}`)
            if (error.response) {
                logger.error(`Response status: ${error.response.status}`)
                logger.error(`Response data: ${JSON.stringify(error.response.data)}`)
            }
            return {
                success: false,
                serialNumber: serialNumber,
                error: error.message,
                status: error.response?.status || 0,
            }
        }
    }

    getSoapAction(operation) {
        switch (operation) {
            case constants.SOAP_OPERATIONS.ADD_EMPLOYEE:
                return "http://tempuri.org/AddEmployee"
            case constants.SOAP_OPERATIONS.DELETE_USER:
                return "http://tempuri.org/DeleteUser"
            case constants.SOAP_OPERATIONS.BLOCK_USER:
            case constants.SOAP_OPERATIONS.UNBLOCK_USER:
                return "http://tempuri.org/BlockUnblockUser"
            default:
                return ""
        }
    }

    async makeSoapRequestsForAllSerials(operation, data) {
        const promises = constants.MACHINE_SERIALS.map((serialNumber) =>
            this.makeSoapRequest(operation, data, serialNumber),
        )

        try {
            const results = await Promise.allSettled(promises)
            return results.map((result, index) => {
                if (result.status === "fulfilled") {
                    return result.value
                } else {
                    return {
                        success: false,
                        serialNumber: constants.MACHINE_SERIALS[index],
                        error: result.reason.message || "Unknown error",
                    }
                }
            })
        } catch (error) {
            logger.error("Error in batch SOAP requests:", error)
            throw error
        }
    }

    async testConnection() {
        try {
            const testData = {
                EmployeeCode: "TEST_001",
                EmployeeName: "Test User",
                CardNumber: "123456",
            }

            logger.info("Testing SOAP connection...")
            const result = await this.makeSoapRequest(
                constants.SOAP_OPERATIONS.ADD_EMPLOYEE,
                testData,
                constants.MACHINE_SERIALS[0],
            )

            return {
                success: result.success,
                message: result.success ? "SOAP service connection successful" : "SOAP service connection failed",
                details: result,
            }
        } catch (error) {
            logger.error("SOAP connection test failed:", error.message)
            return {
                success: false,
                message: "SOAP service connection test failed",
                error: error.message,
            }
        }
    }
}

module.exports = new SoapService()
