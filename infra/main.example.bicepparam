using './main.bicep'

param namePrefix = 'heretohelp'
param location = 'switzerlandnorth'
param hostingPlan = 'consumption'
param recipientEmail = 'ivo.arnet@outlook.com'
param allowedOrigins = ['https://hereto.help']
param contactEnabled = false
param operatorObjectId = readEnvironmentVariable('CONTACT_OPERATOR_OBJECT_ID', '')
param openAiModel = readEnvironmentVariable('OPENAI_MODEL', '')
param openAiApiKey = readEnvironmentVariable('OPENAI_API_KEY', '')
param contactRateSecret = readEnvironmentVariable('CONTACT_RATE_SECRET')
