targetScope = 'resourceGroup'

@description('Short lowercase prefix. Resource names also receive a deterministic unique suffix.')
@minLength(3)
@maxLength(11)
param namePrefix string = 'heretohelp'

@description('Region for Functions, Storage and Cosmos DB. Check plan availability before deployment.')
param location string = 'switzerlandnorth'

@allowed(['flex', 'consumption', 'basic'])
@description('flex: Linux Flex Consumption FC1, scale to zero. consumption: Windows Y1. basic: paid Windows B1 with Always On.')
param hostingPlan string = 'flex'

@description('Forward complete and incomplete conversations to this operator inbox.')
param recipientEmail string

@description('Allowed frontend origins, without paths or trailing slashes.')
param allowedOrigins array = ['https://hereto.help']

@description('Enable only after application deployment, provider configuration and synthetic end-to-end validation.')
param contactEnabled bool = false

@description('Existing OpenAI model supporting Responses API structured outputs. No model is purchased or provisioned.')
param openAiModel string = ''

@secure()
@description('Existing OpenAI API key, passed through a private parameter file or secret pipeline variable.')
param openAiApiKey string = ''

@secure()
@minLength(32)
@description('Random server-side HMAC key for short-lived abuse-rate buckets. Generate locally; keep stable on redeployment.')
param contactRateSecret string

@description('Optional Entra object id for the operator to read/export conversations in Cosmos DB Data Explorer.')
param operatorObjectId string = ''

@allowed(['Europe', 'United States'])
@description('ACS email data location. This is separate from the Swiss database region.')
param communicationDataLocation string = 'Europe'

var suffix = uniqueString(subscription().subscriptionId, resourceGroup().id, namePrefix)
var functionName = '${namePrefix}-contact-${suffix}'
var storageName = '${namePrefix}${suffix}'
var cosmosName = '${namePrefix}-leads-${suffix}'
var databaseName = 'contact'
var containerName = 'conversations'
var shareName = 'contact-code'
var isFlex = hostingPlan == 'flex'
var tags = { project: 'hereto.help', component: 'contact-agent' }

resource storage 'Microsoft.Storage/storageAccounts@2023-05-01' = {
  name: storageName
  location: location
  tags: tags
  kind: 'StorageV2'
  sku: { name: 'Standard_LRS' }
  properties: {
    minimumTlsVersion: 'TLS1_2'
    supportsHttpsTrafficOnly: true
    allowBlobPublicAccess: false
    accessTier: 'Hot'
  }
}
resource files 'Microsoft.Storage/storageAccounts/fileServices@2023-05-01' = {
  parent: storage
  name: 'default'
}
resource contentShare 'Microsoft.Storage/storageAccounts/fileServices/shares@2023-05-01' = if (!isFlex) {
  parent: files
  name: shareName
  properties: { shareQuota: 1 }
}
resource blobs 'Microsoft.Storage/storageAccounts/blobServices@2023-05-01' = {
  parent: storage
  name: 'default'
}
resource deploymentContainer 'Microsoft.Storage/storageAccounts/blobServices/containers@2023-05-01' = if (isFlex) {
  parent: blobs
  name: 'contact-deployment'
  properties: { publicAccess: 'None' }
}
resource queues 'Microsoft.Storage/storageAccounts/queueServices@2023-05-01' = {
  parent: storage
  name: 'default'
}
resource workQueue 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queues
  name: 'contact-work'
}
resource poisonQueue 'Microsoft.Storage/storageAccounts/queueServices/queues@2023-05-01' = {
  parent: queues
  name: 'contact-work-poison'
}

resource cosmos 'Microsoft.DocumentDB/databaseAccounts@2024-05-15' = {
  name: cosmosName
  location: location
  tags: tags
  kind: 'GlobalDocumentDB'
  properties: {
    databaseAccountOfferType: 'Standard'
    enableFreeTier: true
    disableLocalAuth: true
    enableAutomaticFailover: false
    enableMultipleWriteLocations: false
    capacity: { totalThroughputLimit: 1000 }
    consistencyPolicy: { defaultConsistencyLevel: 'Session' }
    locations: [{ locationName: location, failoverPriority: 0, isZoneRedundant: false }]
  }
}
resource database 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases@2024-05-15' = {
  parent: cosmos
  name: databaseName
  properties: { resource: { id: databaseName }, options: { throughput: 400 } }
}
resource conversations 'Microsoft.DocumentDB/databaseAccounts/sqlDatabases/containers@2024-05-15' = {
  parent: database
  name: containerName
  properties: {
    resource: {
      id: containerName
      partitionKey: { paths: ['/id'], kind: 'Hash', version: 2 }
      defaultTtl: -1
      indexingPolicy: {
        automatic: true
        indexingMode: 'consistent'
        includedPaths: [{ path: '/*' }]
        excludedPaths: [{ path: '/messages/*' }, { path: '/audit/*' }, { path: '/tokenHash/?' }]
      }
    }
  }
}

resource email 'Microsoft.Communication/emailServices@2023-03-31' = {
  name: '${namePrefix}-email-${suffix}'
  location: 'global'
  tags: tags
  properties: { dataLocation: communicationDataLocation }
}
resource emailDomain 'Microsoft.Communication/emailServices/domains@2023-03-31' = {
  parent: email
  name: 'AzureManagedDomain'
  location: 'global'
  properties: { domainManagement: 'AzureManaged', userEngagementTracking: 'Disabled' }
}
resource communication 'Microsoft.Communication/communicationServices@2023-03-31' = {
  name: '${namePrefix}-comms-${suffix}'
  location: 'global'
  tags: tags
  properties: { dataLocation: communicationDataLocation, linkedDomains: [emailDomain.id] }
}

resource plan 'Microsoft.Web/serverfarms@2024-04-01' = {
  name: '${namePrefix}-plan-${suffix}'
  location: location
  tags: tags
  sku: isFlex ? { name: 'FC1', tier: 'FlexConsumption' } : hostingPlan == 'consumption' ? { name: 'Y1', tier: 'Dynamic' } : { name: 'B1', tier: 'Basic', capacity: 1 }
  properties: { reserved: isFlex }
}
var storageConnection = 'DefaultEndpointsProtocol=https;AccountName=${storage.name};AccountKey=${storage.listKeys().keys[0].value};EndpointSuffix=${environment().suffixes.storage}'
var senderAddress = 'DoNotReply@${emailDomain.properties.fromSenderDomain}'

resource functionApp 'Microsoft.Web/sites@2024-04-01' = {
  name: functionName
  location: location
  tags: tags
  kind: isFlex ? 'functionapp,linux' : 'functionapp'
  identity: { type: 'SystemAssigned' }
  properties: union({
    serverFarmId: plan.id
    httpsOnly: true
    clientAffinityEnabled: false
    siteConfig: union({
      minTlsVersion: '1.2'
      scmMinTlsVersion: '1.2'
      ftpsState: 'Disabled'
      cors: { allowedOrigins: allowedOrigins, supportCredentials: false }
      appSettings: concat([
        { name: 'AzureWebJobsStorage', value: storageConnection }
        { name: 'COSMOS_ENDPOINT', value: cosmos.properties.documentEndpoint }
        { name: 'COSMOS_DATABASE', value: databaseName }
        { name: 'COSMOS_CONTAINER', value: containerName }
        { name: 'CONTACT_ALLOWED_ORIGINS', value: join(allowedOrigins, ',') }
        { name: 'CONTACT_RECIPIENT', value: recipientEmail }
        { name: 'CONTACT_ENABLED', value: contactEnabled ? 'true' : 'false' }
        { name: 'CONTACT_RATE_SECRET', value: contactRateSecret }
        { name: 'OPENAI_API_KEY', value: openAiApiKey }
        { name: 'OPENAI_MODEL', value: openAiModel }
        { name: 'COMMUNICATION_CONNECTION_STRING', value: communication.listKeys().primaryConnectionString }
        { name: 'CONTACT_SENDER', value: senderAddress }
      ], isFlex ? [] : [
        { name: 'WEBSITE_CONTENTAZUREFILECONNECTIONSTRING', value: storageConnection }
        { name: 'WEBSITE_CONTENTSHARE', value: shareName }
        { name: 'WEBSITE_RUN_FROM_PACKAGE', value: '1' }
        { name: 'FUNCTIONS_EXTENSION_VERSION', value: '~4' }
        { name: 'FUNCTIONS_WORKER_RUNTIME', value: 'node' }
        { name: 'WEBSITE_NODE_DEFAULT_VERSION', value: '~24' }
      ])
    }, isFlex ? {} : { alwaysOn: hostingPlan == 'basic', use32BitWorkerProcess: false })
  }, isFlex ? {
    functionAppConfig: {
      runtime: { name: 'node', version: '24' }
      deployment: {
        storage: {
          type: 'blobContainer'
          value: '${storage.properties.primaryEndpoints.blob}contact-deployment'
          authentication: {
            type: 'StorageAccountConnectionString'
            storageAccountConnectionStringName: 'AzureWebJobsStorage'
          }
        }
      }
      scaleAndConcurrency: {
        maximumInstanceCount: 1
        instanceMemoryMB: 512
        // No Always Ready instances: the app can scale to zero.
      }
    }
  } : {})
  dependsOn: [contentShare, deploymentContainer, workQueue, conversations]
}

resource writerRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-05-15' = {
  parent: cosmos
  name: guid(cosmos.id, functionApp.id, 'contact-writer')
  properties: {
    principalId: functionApp.identity.principalId
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000002'
    scope: cosmos.id
  }
}
resource operatorRole 'Microsoft.DocumentDB/databaseAccounts/sqlRoleAssignments@2024-05-15' = if (!empty(operatorObjectId)) {
  parent: cosmos
  name: guid(cosmos.id, operatorObjectId, 'contact-reader')
  properties: {
    principalId: operatorObjectId
    roleDefinitionId: '${cosmos.id}/sqlRoleDefinitions/00000000-0000-0000-0000-000000000001'
    scope: cosmos.id
  }
}

output functionAppName string = functionApp.name
output contactApiUrl string = 'https://${functionApp.properties.defaultHostName}/api/contact'
output cosmosAccountName string = cosmos.name
output cosmosEndpoint string = cosmos.properties.documentEndpoint
output storageAccountName string = storage.name
output senderEmail string = senderAddress
output communicationServiceName string = communication.name
output hostingPlanName string = plan.name
