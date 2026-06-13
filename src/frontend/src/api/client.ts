import { API_BASE_URL } from '../constants';
import type { ErrorDTO } from '../types';

/**
 * Custom error class that carries backend ErrorDTO information
 */
export class ApiError extends Error {
  public errorCode: string;
  public resource: string;
  public details: string | null;
  public status: number;

  constructor(dto: ErrorDTO, status: number) {
    super(dto.message);
    this.errorCode = dto.errorCode;
    this.resource = dto.resource;
    this.details = dto.details;
    this.status = status;
  }
}

function getToken(): string | null {
  return localStorage.getItem('token');
}

export function setToken(token: string): void {
  localStorage.setItem('token', token);
}

export function setRefreshToken(refreshToken: string): void {
  localStorage.setItem('refreshToken', refreshToken);
}

export function getRefreshTokenValue(): string | null {
  return localStorage.getItem('refreshToken');
}

export function clearTokens(): void {
  localStorage.removeItem('token');
  localStorage.removeItem('refreshToken');
}

export function isAuthenticated(): boolean {
  return getToken() !== null;
}

/**
 * Core fetch wrapper that handles auth headers, JSON parsing, and error handling
 */
async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    let errorDto: ErrorDTO;
    try {
      errorDto = await response.json();
    } catch {
      errorDto = {
        errorCode: 'UNKNOWN',
        resource: path,
        message: `Помилка сервера: ${response.status}`,
        details: null,
      };
    }
    throw new ApiError(errorDto, response.status);
  }

  // Handle empty responses (204 No Content)
  if (response.status === 204) {
    return undefined as unknown as T;
  }

  return response.json();
}

/**
 * Download a file from the API
 */
async function downloadFile(path: string, filename: string): Promise<void> {
  const token = getToken();
  const headers: Record<string, string> = {};

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, { headers });

  if (!response.ok) {
    let errorDto: ErrorDTO;
    try {
      errorDto = await response.json();
    } catch {
      errorDto = {
        errorCode: 'UNKNOWN',
        resource: path,
        message: `Помилка завантаження: ${response.status}`,
        details: null,
      };
    }
    throw new ApiError(errorDto, response.status);
  }

  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const api = {
  request,
  downloadFile,
};


