import { api, setToken, setRefreshToken, clearTokens, getRefreshTokenValue } from './client';
import { DEMO_MODE, demoApi } from './demo';
import type { AuthResponseDTO, LoginDTO, RegisterDTO } from '../types';

export const authApi = {
  async login(data: LoginDTO): Promise<AuthResponseDTO> {
    if (DEMO_MODE) {
      const response = await demoApi.auth.login(data.username, data.password);
      setToken(response.token);
      setRefreshToken(response.refreshToken);
      return response;
    }
    const response = await api.request<AuthResponseDTO>('/auth/login', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setToken(response.token);
    setRefreshToken(response.refreshToken);
    return response;
  },

  async register(data: RegisterDTO): Promise<AuthResponseDTO> {
    if (DEMO_MODE) {
      const response = await demoApi.auth.register(data.username, data.password);
      setToken(response.token);
      setRefreshToken(response.refreshToken);
      return response;
    }
    const response = await api.request<AuthResponseDTO>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    setToken(response.token);
    setRefreshToken(response.refreshToken);
    return response;
  },

  async logout(): Promise<void> {
    if (DEMO_MODE) {
      clearTokens();
      return demoApi.auth.logout();
    }
    try {
      await api.request<void>('/auth/logout', { method: 'POST' });
    } finally {
      clearTokens();
    }
  },

  async refresh(): Promise<AuthResponseDTO> {
    if (DEMO_MODE) {
      const response = await demoApi.auth.refresh();
      setToken(response.token);
      setRefreshToken(response.refreshToken);
      return response;
    }
    const refreshToken = getRefreshTokenValue();
    if (!refreshToken) {
      throw new Error('No refresh token');
    }
    const response = await api.request<AuthResponseDTO>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
    setToken(response.token);
    setRefreshToken(response.refreshToken);
    return response;
  },
};

