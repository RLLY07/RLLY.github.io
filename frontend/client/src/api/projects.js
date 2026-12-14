import { apiRequest } from './httpClient'

const collectionPath = '/api/projects'

export const projectsApi = {
  list: ({ signal } = {}) => apiRequest(collectionPath, { signal }).then(({ data }) => data),
  get: (id, { signal } = {}) => apiRequest(`${collectionPath}/${id}`, { signal }).then(({ data }) => data),
  create: (project) => apiRequest(collectionPath, { method: 'POST', body: project }).then(({ data }) => data),
  update: (id, project) => apiRequest(`${collectionPath}/${id}`, { method: 'PUT', body: project }),
  remove: (id) => apiRequest(`${collectionPath}/${id}`, { method: 'DELETE' }),
}
