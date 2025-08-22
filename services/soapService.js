const axios = require('axios');
const xml2js = require('xml2js');
const logger = require('../utils/logger');
const constants = require('../config/constants');

class SoapService {
    constructor() {
        this.parser = new xml2js.Parser({
            explicitArray: false,
            ignoreAttrs: true
        });
        this.builder = new xml2js.Builder();
    }

    async makeSoapRequest(url, operation, data) {
        try {
            const soapAction = `http://tempuri.org/${operation}`;
            const xmlBody = this.buildSoapEnvelope(operation, data);

            logger.info(`Making SOAP request to ${url} for operation ${operation}`);

            const response = await axios.post(url, xmlBody, {
                headers: {
                    'Content-Type': 'text/xml; charset=utf-8',
                    'SOAPAction': soapAction
                },
                timeout: 30000 // 30 seconds timeout
            });

            const result = await this.parser.parseStringPromise(response.data);
            logger.info(`SOAP request successful for operation ${operation}`);

            return result;
        } catch (error) {
            logger.error(`SOAP request failed for operation ${operation}:`, error.message);
            throw error;
        }
    }

    buildSoapEnvelope(operation, data) {
        const soapData = { ...constants.SOAP_CREDENTIALS, ...data };
        console.log("SOAP DATA from soap service= >  ", soapData);
        let bodyContent = '';
        switch (operation) {
            case constants.SOAP_OPERATIONS.ADD_EMPLOYEE:
                bodyContent = `
          <AddEmployee xmlns="http://tempuri.org/">
            <APIKey>${soapData.APIKey}</APIKey>
            <EmployeeCode>${soapData.EmployeeCode}</EmployeeCode>
            <EmployeeName>${soapData.EmployeeName}</EmployeeName>
            <CardNumber>${soapData.CardNumber || ''}</CardNumber>
            <SerialNumber>${soapData.SerialNumber}</SerialNumber>
            <UserName>pdfitness</UserName>
            <UserPassword>pdFitness@2025</UserPassword>
            <CommandId>1</CommandId>
          </AddEmployee>
        `;
                break;

            case constants.SOAP_OPERATIONS.DELETE_USER:
                bodyContent = `
          <DeleteUser xmlns="http://tempuri.org/">
            <APIKey>${soapData.APIKey}</APIKey>
            <EmployeeCode>${soapData.EmployeeCode}</EmployeeCode>
            <SerialNumber>${soapData.SerialNumber}</SerialNumber>
            <UserName>pdfitness</UserName>
            <UserPassword>pdFitness@2025</UserPassword>
            <CommandId>1</CommandId>
          </DeleteUser>
        `;
                break;

            default:
                throw new Error(`Unknown SOAP operation: ${operation}`);
        }

        return `<?xml version="1.0" encoding="utf-8"?>
<soap:Envelope xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/">
  <soap:Body>
    ${bodyContent}
  </soap:Body>
</soap:Envelope>`;
    }
}

module.exports = new SoapService();