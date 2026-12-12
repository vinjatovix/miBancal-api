export const API_PREFIXES = {
  auth: '/api/v1/auth',
  health: '/api/v1/health',
  testError: '/api/v1/error',
  families: '/api/v1/families',
  anomalies: '/api/v1/anomalies',
  anomalyAlerts: '/api/v1/anomaly-alerts',
  gardenInputs: '/api/v1/garden-inputs',
  plants: '/api/v1/plants',
  beds: '/api/v1/beds',
  plantInstances: '/api/v1/plant-instances',
  users: '/api/v1/users',
  bookmarks: '/api/v1/bookmarks',
  plantRelations: '/api/v1/plant-relations',
  locations: '/api/v1/locations',
  seedLots: '/api/v1/seed-lots',
  reminders: '/api/v1/reminders',
  weather: '/api/v1/weather'
} as const;
