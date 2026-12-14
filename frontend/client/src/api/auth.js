import { apiRequest, refreshCsrfToken } from './httpClient'

export const authApi = {
  currentUser: () => apiRequest('/api/auth/me').then(({ data }) => data),
  async register(credentials) {
    await apiRequest('/api/auth/register', { method: 'POST', body: credentials })
    await refreshCsrfToken()
  },
  async login(credentials) {
    await apiRequest('/api/auth/login', { method: 'POST', body: credentials })
    await refreshCsrfToken()
  },
  async logout() {
    await apiRequest('/api/auth/logout', { method: 'POST' })
    await refreshCsrfToken()
  },
}
