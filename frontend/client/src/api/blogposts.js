import { apiRequest } from './httpClient'

const collectionPath = '/api/blogposts'

export const blogpostsApi = {
  list: ({ signal } = {}) => apiRequest(collectionPath, { signal }).then(({ data }) => data),
  get: (id, { signal } = {}) => apiRequest(`${collectionPath}/${id}`, { signal }).then(({ data }) => data),
  create: (blogpost) => apiRequest(collectionPath, { method: 'POST', body: blogpost }).then(({ data }) => data),
  update: (id, blogpost) => apiRequest(`${collectionPath}/${id}`, { method: 'PUT', body: blogpost }),
  remove: (id) => apiRequest(`${collectionPath}/${id}`, { method: 'DELETE' }),
}
